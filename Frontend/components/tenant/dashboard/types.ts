export type FollowUpItem = {
  _id?: string;
  leadId?: string;
  scheduledAt?: string;
  leadName?: string;
  mobile?: string;
  phone?: string;
  email?: string;
  urgency?: string;
  status?: string;
  assignedCounsellor?: { name?: string };
};

export type DueFollowUps = {
  overdue: FollowUpItem[];
  dueToday: FollowUpItem[];
  upcoming: FollowUpItem[];
  pending: FollowUpItem[];
};

export type ApplicationItem = {
  _id?: string;
  id?: string;
  studentId?: { fullName?: string; name?: string };
  leadId?: { fullName?: string };
  updatedAt?: string;
  createdAt?: string;
  status?: string;
  // for countByKeys
  preferredCountry?: string;
  destinationCountry?: string;
  country?: string;
  selectedCourse?: { name?: string };
  courseName?: string;
  preferredCourse?: string;
  program?: { name?: string };
};

export type UserItem = {
  // Define based on API response if known, otherwise keep it minimal
  _id: string;
  name: string;
};

export type NotificationItem = {
  _id?: string;
  id?: string;
  createdAt?: string;
  title?: string;
  message?: string;
  link?: string;
  type?: string;
};

export type TaskItem = {
  _id?: string;
  id?: string;
  title?: string;
  assignedTo?: { name?: string };
  dueDate?: string;
  status?: string;
  derivedStatus?: string;
  scheduledAt?: string; // for eventCounts
};

export type PipelineStage = {
  key: string;
  label: string;
};

export type LeadItem = {
  // for countByKeys
  preferredCountry?: string;
  destinationCountry?: string;
  country?: string;
  selectedCourse?: { name?: string };
  courseName?: string;
  preferredCourse?: string;
  program?: { name?: string };
  leadSource?: string;
  source?: string;
  sourceName?: string;
  assignedCounsellor?: { name?: string };
  createdAt?: string;
  lastActivityAt?: string;
  isHot?: boolean;
  isLost?: boolean;
  isConverted?: boolean;
  convertedToStudent?: boolean;
  followUps?: Array<{ status?: string }>;
  branchName?: string;
  branchId?: { name?: string } | string;
};

export type QueueItem = {
  key: string;
  label: string;
  count: number;
  description?: string;
  tone?: string;
};

export type PipelineData = {
  stages: PipelineStage[];
  pipeline: Record<string, { count: number; leads: LeadItem[] }>;
  queues?: QueueItem[];
};

export type InvoiceItem = {
  status?: string;
};

export type AttendanceRecord = {
  status: 'present' | 'late' | 'absent';
};

export type AttendanceData = {
  records: AttendanceRecord[];
  usersOnLeave: any[]; // Define if structure is known
};

export type LeaveItem = {
  // Define if structure is known
};

export type BranchPerformanceItem = {
  branchId: string;
  branchName: string;
  leads: number;
  converted: number;
  overdueFollowUps?: number;
};

export type TenantDashboardData = {
  stats: {
    totalLeads?: number;
    totalStudents?: number;
    totalApplications?: number;
    revenue?: number;
    applicationsByStatus?: Record<string, number>;
    branchPerformance?: BranchPerformanceItem[];
  };
  counts: {
    overdue?: number;
    dueToday?: number;
    pending?: number;
  };
  dueFollowUps: DueFollowUps;
  applications: ApplicationItem[];
  users: UserItem[];
  notifications: NotificationItem[];
  tasks: TaskItem[];
  pipeline: PipelineData;
  invoices: InvoiceItem[];
  attendance: AttendanceData;
  leaves: LeaveItem[];
};
