const Lead = require('../models/Lead');
const Student = require('../models/Student');
const Applicant = require('../models/Applicant');
const Invoice = require('../models/Invoice');
const StudentAcademicProfile = require('../models/StudentAcademicProfile');
const StudentTestScore = require('../models/StudentTestScore');
const CareerInterestProfile = require('../models/CareerInterestProfile');
const Note = require('../models/Note');
const CallLog = require('../models/CallLog');
const OfficeVisit = require('../models/OfficeVisit');
const LeadActivityLog = require('../models/LeadActivityLog');
const CourseRecommendation = require('../models/CourseRecommendation');
const { refreshLeadIntelligence } = require('../services/leadIntelligence.service');
const {
  buildScopedClause,
  mergeFiltersWithAnd,
} = require('../services/accessControl.service');

const loadScopedProfileTarget = async ({ user, companyId, id, type }) => {
  // Apply per-role scope so a counsellor cannot read another counsellor's lead/student record
  // through this endpoint. Same access rule as student.controller / sales.controller.
  const moduleKey = type === 'student' ? 'students' : 'leads';
  const scopeClause = await buildScopedClause(user, moduleKey, {
    branchField: 'branchId',
    assigneeFields:
      type === 'student'
        ? ['assignedCounselor', 'assignedTo']
        : ['assignedCounsellor', 'assignedTo', 'primaryAssigneeId'],
    creatorFields: ['createdByUser'],
    ownerFields: type === 'lead' ? ['ownerUserId'] : [],
  });

  const filter = mergeFiltersWithAnd({ _id: id, companyId }, scopeClause);

  if (type === 'student') {
    return Student.findOne(filter)
      .populate('assignedCounselor', 'name email role primaryRoleKey')
      .populate('createdByUser', 'name email role primaryRoleKey')
      .populate('branchId', 'name code isHeadOffice');
  }

  return Lead.findOne(filter)
    .populate('assignedCounsellor', 'name email role primaryRoleKey')
    .populate('assignedTo', 'name email role primaryRoleKey')
    .populate('primaryAssigneeId', 'name email role primaryRoleKey')
    .populate('createdByUser', 'name email role primaryRoleKey')
    .populate('branchId', 'name code isHeadOffice')
    .populate('activities.performedBy', 'name email')
    .populate('followUps.scheduledBy', 'name email')
    .populate('followUps.completedBy', 'name email');
};

const toActivityRow = (activity = {}) => ({
  _id: activity._id,
  type: activity.type || 'activity',
  message: activity.description || activity.message || 'Workflow activity updated.',
  createdAt: activity.createdAt || activity.updatedAt || new Date(),
  createdBy: activity.createdBy || {
    firstName:
      activity.performedBy?.name?.split(' ').slice(0, -1).join(' ') ||
      activity.performedBy?.name ||
      '',
    lastName: activity.performedBy?.name?.split(' ').slice(-1).join(' ') || '',
  },
});

const buildDocumentFeed = ({ student = null, applications = [] }) => {
  const studentDocuments = (student?.documents || []).map((document, index) => ({
    _id: `${student?._id || 'student'}-document-${index}`,
    source: 'student',
    name: document.name || 'Student document',
    type: document.status || 'pending',
    status: document.status || 'pending',
    url: document.url || '',
    createdAt: document.uploadedAt || student.updatedAt || student.createdAt || new Date(),
  }));

  const applicationDocuments = applications.flatMap((application) =>
    (application?.documents || []).map((document, index) => ({
      _id: `${application._id}-application-document-${index}`,
      source: 'application',
      name: document.name || 'Application document',
      type: `${application.universityName || 'Application'} / ${document.status || 'pending'}`,
      status: document.status || 'pending',
      notes: document.notes || '',
      createdAt: application.updatedAt || application.createdAt || new Date(),
    }))
  );

  return [...studentDocuments, ...applicationDocuments].sort(
    (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
  );
};

const buildPaymentFeed = (invoices = []) =>
  invoices.map((invoice) => ({
    _id: invoice._id,
    reference: invoice.invoiceNumber,
    amount: invoice.totalAmount || 0,
    amountCurrency: invoice.currency || 'USD',
    status: invoice.status || 'draft',
    dueDate: invoice.dueDate || null,
    paidAt: invoice.paidAt || null,
    description:
      invoice.items?.map((item) => item.description).filter(Boolean).join(', ') ||
      invoice.notes ||
      'Operational invoice',
    createdAt: invoice.createdAt,
  }));

exports.getFullProfile = async (req, res) => {
  try {
    const { id } = req.params;
    const { type } = req.query; // 'lead' or 'student'

    let profileData = null;
    let queryObj = {};

    profileData = await loadScopedProfileTarget({ user: req.user, companyId: req.companyId, id, type });
    queryObj = type === 'student' ? { studentId: id } : { leadId: id };

    if (!profileData) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    const linkedLeadId =
      type === 'student' ? profileData.leadId || profileData.leadSnapshot?._id || null : profileData._id;
    const linkedStudentId =
      type === 'student' ? profileData._id : profileData.studentId || null;

    const [
      linkedLead,
      linkedStudent,
      academicProfile,
      testScores,
      careerInterest,
      notes,
      callLogs,
      officeVisits,
      activityLogs,
      courseRecommendations,
      applications,
      invoices,
    ] = await Promise.all([
      linkedLeadId
        ? Lead.findOne({ _id: linkedLeadId, companyId: req.companyId })
          .populate('assignedCounsellor', 'name email role primaryRoleKey')
          .populate('assignedTo', 'name email role primaryRoleKey')
          .populate('primaryAssigneeId', 'name email role primaryRoleKey')
          .populate('createdByUser', 'name email role primaryRoleKey')
          .populate('branchId', 'name code isHeadOffice')
          .populate('activities.performedBy', 'name email')
          .populate('followUps.scheduledBy', 'name email')
          .populate('followUps.completedBy', 'name email')
        : Promise.resolve(null),
      linkedStudentId
        ? Student.findOne({ _id: linkedStudentId, companyId: req.companyId })
          .populate('assignedCounselor', 'name email role primaryRoleKey')
          .populate('createdByUser', 'name email role primaryRoleKey')
          .populate('branchId', 'name code isHeadOffice')
        : Promise.resolve(null),
      StudentAcademicProfile.findOne(queryObj),
      StudentTestScore.find(queryObj),
      CareerInterestProfile.findOne(queryObj),
      Note.find({ companyId: req.companyId, ...queryObj }).populate('author', 'firstName lastName').sort({ createdAt: -1 }),
      CallLog.find({ companyId: req.companyId, ...queryObj }).populate('handledBy', 'firstName lastName').sort({ createdAt: -1 }),
      OfficeVisit.find({ companyId: req.companyId, ...queryObj }).populate('handledBy', 'firstName lastName').sort({ createdAt: -1 }),
      LeadActivityLog.find({ companyId: req.companyId, ...(type === 'lead' ? { leadId: id } : { metadata: { studentId: id } }) }).populate('createdBy', 'firstName lastName').sort({ createdAt: -1 }),
      CourseRecommendation.find({ companyId: req.companyId, ...queryObj })
        .populate({
          path: 'courseId',
          populate: {
            path: 'universityId',
            select: 'name country city',
          },
        })
        .sort({ createdAt: -1 }),
      linkedStudentId
        ? Applicant.find({ companyId: req.companyId, studentId: linkedStudentId })
          .populate('assignedOfficer', 'name email role primaryRoleKey')
          .sort({ createdAt: -1 })
        : Promise.resolve([]),
      linkedStudentId
        ? Invoice.find({
          companyId: req.companyId,
          studentId: linkedStudentId,
          status: { $ne: 'void' },
        }).sort({ createdAt: -1 })
        : Promise.resolve([]),
    ]);

    const activeLead = type === 'lead' ? profileData : linkedLead;
    const activeStudent = type === 'student' ? profileData : linkedStudent;
    const embeddedActivityLogs = (activeLead?.activities || []).map(toActivityRow);
    const combinedActivityLogs = [...embeddedActivityLogs, ...(activityLogs || []).map(toActivityRow)].sort(
      (left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
    );
    const followUps = Array.isArray(activeLead?.followUps) ? activeLead.followUps : [];
    const documents = buildDocumentFeed({
      student: activeStudent,
      applications,
    });
    const payments = buildPaymentFeed(invoices);

    return res.status(200).json({
      success: true,
      data: {
        profile: profileData,
        leadRecord: activeLead,
        studentRecord: activeStudent,
        academicProfile,
        testScores,
        careerInterest,
        notes,
        callLogs,
        officeVisits,
        activityLogs: combinedActivityLogs,
        courseRecommendations,
        followUps,
        applications,
        payments,
        documents,
      }
    });

  } catch (error) {
    console.error('Error in getFullProfile:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.addNote = async (req, res) => {
  try {
    const { id } = req.params;
    const { type } = req.query;
    const { content, isInternal } = req.body;
    const profileTarget = await loadScopedProfileTarget({ user: req.user, companyId: req.companyId, id, type });

    if (!profileTarget) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    const note = new Note({
      companyId: req.companyId,
      content,
      isInternal,
      author: req.user.id
    });

    if (type === 'student') note.studentId = id;
    else note.leadId = id;

    await note.save();

    res.status(201).json({ success: true, data: note });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.addCallLog = async (req, res) => {
  try {
    const { id } = req.params;
    const { type } = req.query;
    const payload = req.body;
    const profileTarget = await loadScopedProfileTarget({ user: req.user, companyId: req.companyId, id, type });

    if (!profileTarget) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    const callLog = new CallLog({
      ...payload,
      companyId: req.companyId,
      handledBy: req.user.id
    });

    if (type === 'student') callLog.studentId = id;
    else callLog.leadId = id;

    await callLog.save();
    if (type !== 'student') {
      const lead = await Lead.findById(id);
      if (lead) {
        await refreshLeadIntelligence({
          companyId: lead.companyId,
          lead,
          actorId: req.user?._id || req.user?.id || null,
          persist: true,
          triggerType: 'ai_refresh',
        });
      }
    }

    res.status(201).json({ success: true, data: callLog });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.addOfficeVisit = async (req, res) => {
  try {
    const { id } = req.params;
    const { type } = req.query;
    const payload = req.body;
    const profileTarget = await loadScopedProfileTarget({ user: req.user, companyId: req.companyId, id, type });

    if (!profileTarget) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    const visit = new OfficeVisit({
      ...payload,
      companyId: req.companyId,
      handledBy: req.user.id
    });

    if (type === 'student') visit.studentId = id;
    else visit.leadId = id;

    await visit.save();
    if (type !== 'student') {
      const lead = await Lead.findById(id);
      if (lead) {
        await refreshLeadIntelligence({
          companyId: lead.companyId,
          lead,
          actorId: req.user?._id || req.user?.id || null,
          persist: true,
          triggerType: 'ai_refresh',
        });
      }
    }

    res.status(201).json({ success: true, data: visit });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

exports.updateProfileData = async (req, res) => {
  try {
    const { id } = req.params;
    const { type } = req.query;
    const { academicProfile, testScores, careerInterest } = req.body;
    const profileTarget = await loadScopedProfileTarget({ user: req.user, companyId: req.companyId, id, type });
    const queryObj = type === 'student' ? { studentId: id } : { leadId: id };

    if (!profileTarget) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }

    if (academicProfile) {
      await StudentAcademicProfile.findOneAndUpdate(queryObj, { ...academicProfile, ...queryObj }, { upsert: true, new: true });
    }
     
    // Simplified test score handling to just add/update what's sent. Complex sync might be needed in a real app.
    if (testScores && testScores.length > 0) {
      // Clear existing for simplicity and add new ones (or could upsert by testType)
      await StudentTestScore.deleteMany(queryObj);
      const toInsert = testScores.map((ts) => ({ ...ts, ...queryObj }));
      await StudentTestScore.insertMany(toInsert);
    }

    if (careerInterest) {
      await CareerInterestProfile.findOneAndUpdate(queryObj, { ...careerInterest, ...queryObj }, { upsert: true, new: true });
    }

    res.status(200).json({ success: true, message: 'Profile data updated successfully' });
  } catch (error) {
    console.error('Error in updateProfileData:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
