'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Clock3, PlusCircle } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import {
  DataTableSurface,
  FilterToolbar,
  InlineStats,
  SectionCard,
  SectionHeader,
} from '@/components/app/design-system';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
} from '@/components/app/shared';
import { useAuth } from '@/context/AuthContext';
import { authAPI, taskAPI } from '@/services/api';
import { getApiErrorMessage } from '@/services/apiUtils';
import { hasPermission } from '@/services/access';

const INITIAL_FORM = {
  title: '',
  description: '',
  assignedTo: '',
  dueDate: '',
  priority: 'medium',
};

const getTaskTone = (task: any) => {
  const derivedStatus = String(task?.derivedStatus || task?.status || '').toLowerCase();
  if (derivedStatus === 'completed') return 'success';
  if (derivedStatus === 'blocked') return 'danger';
  if (derivedStatus === 'overdue') return 'warning';
  if (derivedStatus === 'in_progress') return 'info';
  return 'neutral';
};

const formatDateLabel = (value: string) => {
  if (!value) return 'Not scheduled';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? 'Not scheduled' : parsed.toLocaleString();
};

export default function TenantTasksRoute() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ status: 'all', search: '' });
  const [form, setForm] = useState(INITIAL_FORM);

  const canCreateTask = hasPermission(user, 'tasks', 'create');
  const canEditTask = hasPermission(user, 'tasks', 'edit');

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [taskResponse, userResponse] = await Promise.all([
        taskAPI.getTasks(
          filters.status !== 'all' || filters.search
            ? {
                ...(filters.status !== 'all' ? { status: filters.status } : {}),
                ...(filters.search ? { search: filters.search } : {}),
              }
            : undefined
        ),
        authAPI.getUsers({ compact: 'dashboard' }),
      ]);

      setTasks(taskResponse.data?.data?.tasks || []);
      setUsers(userResponse.data?.data?.users || []);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to load task board.'));
    } finally {
      setLoading(false);
    }
  }, [filters.search, filters.status]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const taskStats = useMemo(() => {
    return [
      {
        label: 'Open tasks',
        value: tasks.filter((task) => task.status !== 'completed').length,
        helper: 'Everything still moving through the tenant team',
      },
      {
        label: 'Overdue',
        value: tasks.filter((task) => task.derivedStatus === 'overdue').length,
        helper: 'Needs escalation or reassignment',
      },
      {
        label: 'In progress',
        value: tasks.filter((task) => task.status === 'in_progress').length,
        helper: 'Actively being worked',
      },
      {
        label: 'Completed',
        value: tasks.filter((task) => task.status === 'completed').length,
        helper: 'Closed operational work',
      },
    ];
  }, [tasks]);

  const handleCreateTask = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canCreateTask) return;

    setSaving(true);
    setError('');

    try {
      await taskAPI.createTask({
        title: form.title.trim(),
        description: form.description.trim(),
        assignedTo: form.assignedTo,
        dueDate: new Date(form.dueDate).toISOString(),
        priority: form.priority,
      });
      setForm(INITIAL_FORM);
      await loadTasks();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to create task.'));
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId: string, status: string) => {
    if (!canEditTask) return;

    try {
      await taskAPI.updateTask(taskId, { status });
      await loadTasks();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, 'Failed to update task.'));
    }
  };

  return (
    <AppShell
      title="Tasks"
      description="Create, assign, and track tenant work without silently assigning critical actions to unavailable staff."
    >
      {loading ? <LoadingState label="Loading task board..." /> : null}
      {!loading && error ? <ErrorState message={error} onRetry={loadTasks} /> : null}

      {!loading && !error ? (
        <div className="space-y-6">
          <SectionCard tone="muted">
            <SectionHeader
              eyebrow="Execution Board"
              title="Tenant-safe task management"
              description="Tasks inherit the tenant RBAC model and block assignments when approved leave or absence makes the assignee unavailable."
            />
            <InlineStats className="mt-6" items={taskStats} />
          </SectionCard>

          {canCreateTask ? (
            <SectionCard>
              <SectionHeader
                eyebrow="Create Task"
                title="Add a new operational task"
                description="Assignments are validated against attendance and leave before the task is saved."
              />

              <form className="mt-6 grid gap-4 lg:grid-cols-2" onSubmit={handleCreateTask}>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Title</span>
                  <input
                    className="ds-field"
                    onChange={(event) =>
                      setForm((current) => ({ ...current, title: event.target.value }))
                    }
                    placeholder="Collect passport scan"
                    value={form.title}
                  />
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Assign to</span>
                  <select
                    className="ds-field"
                    onChange={(event) =>
                      setForm((current) => ({ ...current, assignedTo: event.target.value }))
                    }
                    value={form.assignedTo}
                  >
                    <option value="">Select a team member</option>
                    {users.map((member) => (
                      <option key={member._id} value={member._id}>
                        {member.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-2 lg:col-span-2">
                  <span className="text-sm font-semibold text-slate-700">Description</span>
                  <textarea
                    className="ds-field min-h-28"
                    onChange={(event) =>
                      setForm((current) => ({ ...current, description: event.target.value }))
                    }
                    placeholder="Add notes, reminders, or expected outcome"
                    value={form.description}
                  />
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Due date</span>
                  <input
                    className="ds-field"
                    onChange={(event) =>
                      setForm((current) => ({ ...current, dueDate: event.target.value }))
                    }
                    type="datetime-local"
                    value={form.dueDate}
                  />
                </label>

                <label className="space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Priority</span>
                  <select
                    className="ds-field"
                    onChange={(event) =>
                      setForm((current) => ({ ...current, priority: event.target.value }))
                    }
                    value={form.priority}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>

                <div className="lg:col-span-2">
                  <button
                    className="ds-button-primary inline-flex items-center gap-2"
                    disabled={
                      saving ||
                      !form.title.trim() ||
                      !form.assignedTo ||
                      !form.dueDate
                    }
                    type="submit"
                  >
                    <PlusCircle className="h-4 w-4" />
                    {saving ? 'Creating task...' : 'Create task'}
                  </button>
                </div>
              </form>
            </SectionCard>
          ) : null}

          <DataTableSurface>
            <SectionHeader
              eyebrow="Task Queue"
              title={`${tasks.length} tasks in scope`}
              description="Managers and assignees can update progress directly from the live board."
            />

            <FilterToolbar className="mt-6">
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Search
                </span>
                <input
                  className="ds-field"
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, search: event.target.value }))
                  }
                  placeholder="Search title or description"
                  value={filters.search}
                />
              </label>
              <label className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                  Status
                </span>
                <select
                  className="ds-field"
                  onChange={(event) =>
                    setFilters((current) => ({ ...current, status: event.target.value }))
                  }
                  value={filters.status}
                >
                  <option value="all">All</option>
                  <option value="pending">Pending</option>
                  <option value="in_progress">In progress</option>
                  <option value="completed">Completed</option>
                  <option value="blocked">Blocked</option>
                  <option value="overdue">Overdue</option>
                </select>
              </label>
              <div className="flex items-end">
                <button className="ds-button-secondary" onClick={loadTasks} type="button">
                  Refresh
                </button>
              </div>
            </FilterToolbar>

            {tasks.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  icon={Clock3}
                  title="No tasks found"
                  description="Tasks created for this tenant or branch will appear here."
                />
              </div>
            ) : (
              <div className="ds-table-wrap mt-6">
                <table className="ds-table min-w-[980px]">
                  <thead>
                    <tr>
                      <th>Task</th>
                      <th>Assigned to</th>
                      <th>Due</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Update</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((task) => (
                      <tr key={task._id}>
                        <td>
                          <div className="font-semibold text-slate-900">{task.title}</div>
                          <div className="mt-1 text-sm text-slate-500">{task.description || 'No description'}</div>
                        </td>
                        <td>
                          <div className="text-sm font-medium text-slate-800">
                            {task.assignedTo?.name || 'Unassigned'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {task.assignedTo?.primaryRoleKey || task.assignedTo?.role || ''}
                          </div>
                        </td>
                        <td className="text-sm text-slate-600">{formatDateLabel(task.dueDate)}</td>
                        <td>
                          <StatusPill tone={task.priority === 'urgent' ? 'danger' : 'info'}>
                            {String(task.priority || 'medium').replace(/_/g, ' ')}
                          </StatusPill>
                        </td>
                        <td>
                          <StatusPill tone={getTaskTone(task)}>
                            {String(task.derivedStatus || task.status || 'pending').replace(/_/g, ' ')}
                          </StatusPill>
                        </td>
                        <td>
                          {canEditTask ? (
                            <select
                              className="ds-field min-w-[180px] py-2.5"
                              onChange={(event) =>
                                handleStatusChange(task._id, event.target.value)
                              }
                              value={task.status}
                            >
                              <option value="pending">Pending</option>
                              <option value="in_progress">In progress</option>
                              <option value="completed">Completed</option>
                              <option value="blocked">Blocked</option>
                            </select>
                          ) : (
                            <span className="text-sm text-slate-500">View only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataTableSurface>
        </div>
      ) : null}
    </AppShell>
  );
}
