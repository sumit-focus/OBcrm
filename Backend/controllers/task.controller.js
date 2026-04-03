const mongoose = require('mongoose');
const Task = require('../models/Task');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const {
  buildScopedClause,
  hasPermission,
  mergeFiltersWithAnd,
} = require('../services/accessControl.service');
const { getUserAvailability } = require('../services/staffAvailability.service');
const { createNotification } = require('../services/notification.service');

const getScopedTaskFilter = async (req, extra = {}) =>
  mergeFiltersWithAnd(
    { companyId: new mongoose.Types.ObjectId(req.companyId) },
    await buildScopedClause(req.user, 'tasks', {
      branchField: 'branchId',
      assigneeFields: ['assignedTo'],
      creatorFields: ['createdBy'],
      ownerFields: ['assignedTo'],
    }),
    extra
  );

const deriveStatus = (task) => {
  if (!task) return 'pending';
  if (task.status === 'completed') return 'completed';
  if (task.dueDate && new Date(task.dueDate).getTime() < Date.now()) return 'overdue';
  return task.status || 'pending';
};

const serializeTask = (task) => {
  const payload = task?.toObject ? task.toObject() : task;
  return payload ? { ...payload, derivedStatus: deriveStatus(payload) } : null;
};

const resolveAssignee = async (companyId, assigneeId) => {
  if (!assigneeId || !mongoose.Types.ObjectId.isValid(String(assigneeId))) {
    return null;
  }

  return User.findOne({
    _id: assigneeId,
    companyId,
    isActive: true,
  })
    .select('_id name email branchId primaryRoleKey role')
    .lean();
};

const ensureTaskAccess = (req, task) => {
  if (hasPermission(req.user, 'tasks', 'manage') || req.user?.effectiveAccess?.isHeadOffice) {
    return true;
  }

  return String(task.assignedTo || '') === String(req.user?._id || '');
};

exports.getTasks = async (req, res) => {
  try {
    const query = await getScopedTaskFilter(req);

    if (req.query.assignedTo && mongoose.Types.ObjectId.isValid(req.query.assignedTo)) {
      query.assignedTo = new mongoose.Types.ObjectId(req.query.assignedTo);
    }

    if (req.query.branchId && mongoose.Types.ObjectId.isValid(req.query.branchId)) {
      query.branchId = new mongoose.Types.ObjectId(req.query.branchId);
    }

    if (req.query.status && req.query.status !== 'overdue') {
      query.status = String(req.query.status).trim().toLowerCase();
    }

    if (req.query.search) {
      query.$and = query.$and || [];
      query.$and.push({
        $or: [
          { title: { $regex: req.query.search, $options: 'i' } },
          { description: { $regex: req.query.search, $options: 'i' } },
        ],
      });
    }

    if (String(req.query.status || '').toLowerCase() === 'overdue') {
      query.$and = query.$and || [];
      query.$and.push({ status: { $ne: 'completed' } });
      query.$and.push({ dueDate: { $lt: new Date() } });
    }

    const tasks = await Task.find(query)
      .populate('assignedTo', 'name email primaryRoleKey role')
      .populate('createdBy', 'name email primaryRoleKey role')
      .sort({ dueDate: 1, createdAt: -1 });

    return sendSuccess(res, 200, 'Tasks retrieved successfully', {
      tasks: tasks.map(serializeTask),
      total: tasks.length,
    });
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch tasks', error.message);
  }
};

exports.createTask = async (req, res) => {
  try {
    const {
      title,
      description = '',
      assignedTo,
      dueDate,
      status = 'pending',
      priority = 'medium',
      reminderAt = null,
      notes = [],
    } = req.body;

    if (!title || !assignedTo || !dueDate) {
      return sendError(res, 400, 'title, assignedTo, and dueDate are required');
    }

    const assignee = await resolveAssignee(req.companyId, assignedTo);
    if (!assignee) {
      return sendError(res, 404, 'Assigned user not found in your tenant');
    }

    const availability = await getUserAvailability({
      companyId: req.companyId,
      userId: assignee._id,
      targetDate: dueDate,
    });

    if (!availability.isAvailable) {
      return sendError(res, 409, `Cannot assign task to ${assignee.name}: ${availability.detail}`);
    }

    const task = await Task.create({
      companyId: req.companyId,
      branchId: assignee.branchId || req.user?.branchId || null,
      title,
      description,
      assignedTo: assignee._id,
      createdBy: req.user._id,
      dueDate,
      status,
      priority,
      reminderAt,
      notes: Array.isArray(notes)
        ? notes
          .filter((note) => String(note?.content || '').trim())
          .map((note) => ({
            content: String(note.content).trim(),
            createdBy: req.user._id,
          }))
        : [],
      history: [
        {
          action: 'created',
          actorId: req.user._id,
          actorName: req.user.name,
          after: {
            title,
            assignedTo: assignee._id,
            dueDate,
            status,
            priority,
          },
        },
      ],
    });

    await createNotification({
      companyId: req.companyId,
      branchId: task.branchId || null,
      userId: assignee._id,
      type: 'approval',
      title: 'New task assigned',
      message: `${req.user.name} assigned you "${task.title}".`,
      entityType: 'task',
      entityId: task._id,
      metadata: {
        eventKey: `task:${task._id}:assigned:${assignee._id}`,
        dueDate: task.dueDate,
      },
    });

    await AuditLog.logAction({
      companyId: req.companyId,
      branchId: task.branchId || null,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'task_created',
      actionType: 'task',
      module: 'tasks',
      resource: 'task',
      resourceId: task._id,
      targetId: task._id,
      resourceName: task.title,
      changes: {
        after: {
          assignedTo: assignee._id,
          dueDate,
          status,
          priority,
        },
      },
    });

    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name email primaryRoleKey role')
      .populate('createdBy', 'name email primaryRoleKey role');

    return sendSuccess(res, 201, 'Task created successfully', serializeTask(populatedTask));
  } catch (error) {
    return sendError(res, 400, 'Failed to create task', error.message);
  }
};

exports.updateTask = async (req, res) => {
  try {
    const task = await Task.findOne(await getScopedTaskFilter(req, { _id: req.params.id }));
    if (!task) {
      return sendError(res, 404, 'Task not found');
    }

    if (!ensureTaskAccess(req, task)) {
      return sendError(res, 403, 'You do not have permission to update this task');
    }

    const before = {
      title: task.title,
      description: task.description,
      assignedTo: task.assignedTo,
      dueDate: task.dueDate,
      status: task.status,
      priority: task.priority,
    };

    if (typeof req.body.title !== 'undefined') task.title = req.body.title;
    if (typeof req.body.description !== 'undefined') task.description = req.body.description;
    if (typeof req.body.priority !== 'undefined') task.priority = req.body.priority;
    if (typeof req.body.status !== 'undefined') {
      task.status = req.body.status;
      task.completedAt = req.body.status === 'completed' ? new Date() : null;
    }
    if (typeof req.body.dueDate !== 'undefined') task.dueDate = req.body.dueDate;
    if (typeof req.body.reminderAt !== 'undefined') task.reminderAt = req.body.reminderAt || null;

    let nextAssignee = null;
    if (
      typeof req.body.assignedTo !== 'undefined' &&
      String(req.body.assignedTo || '') !== String(task.assignedTo || '')
    ) {
      nextAssignee = await resolveAssignee(req.companyId, req.body.assignedTo);
      if (!nextAssignee) {
        return sendError(res, 404, 'Assigned user not found in your tenant');
      }

      const availability = await getUserAvailability({
        companyId: req.companyId,
        userId: nextAssignee._id,
        targetDate: req.body.dueDate || task.dueDate,
      });

      if (!availability.isAvailable) {
        return sendError(res, 409, `Cannot assign task to ${nextAssignee.name}: ${availability.detail}`);
      }

      task.assignedTo = nextAssignee._id;
      task.branchId = nextAssignee.branchId || task.branchId || null;
    }

    if (String(req.body.note || '').trim()) {
      task.notes.push({
        content: String(req.body.note).trim(),
        createdBy: req.user._id,
      });
    }

    task.history.push({
      action: nextAssignee ? 'reassigned' : 'updated',
      actorId: req.user._id,
      actorName: req.user.name,
      note: String(req.body.note || '').trim(),
      before,
      after: {
        title: task.title,
        description: task.description,
        assignedTo: task.assignedTo,
        dueDate: task.dueDate,
        status: task.status,
        priority: task.priority,
      },
    });

    await task.save();

    if (nextAssignee) {
      await createNotification({
        companyId: req.companyId,
        branchId: task.branchId || null,
        userId: nextAssignee._id,
        type: 'approval',
        title: 'Task reassigned',
        message: `${req.user.name} reassigned "${task.title}" to you.`,
        entityType: 'task',
        entityId: task._id,
        metadata: {
          eventKey: `task:${task._id}:reassigned:${nextAssignee._id}:${task.updatedAt.getTime()}`,
          dueDate: task.dueDate,
        },
      });
    }

    await AuditLog.logAction({
      companyId: req.companyId,
      branchId: task.branchId || null,
      userId: req.user._id,
      userName: req.user.name,
      userEmail: req.user.email,
      userRole: req.user.role,
      action: 'task_updated',
      actionType: 'task',
      module: 'tasks',
      resource: 'task',
      resourceId: task._id,
      targetId: task._id,
      resourceName: task.title,
      changes: {
        before,
        after: {
          title: task.title,
          description: task.description,
          assignedTo: task.assignedTo,
          dueDate: task.dueDate,
          status: task.status,
          priority: task.priority,
        },
      },
    });

    const populatedTask = await Task.findById(task._id)
      .populate('assignedTo', 'name email primaryRoleKey role')
      .populate('createdBy', 'name email primaryRoleKey role');

    return sendSuccess(res, 200, 'Task updated successfully', serializeTask(populatedTask));
  } catch (error) {
    return sendError(res, 400, 'Failed to update task', error.message);
  }
};
