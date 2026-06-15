'use client';

import AppShell from '@/components/app/app-shell';
import { RequireRole, formatRoleLabel } from '@/components/app/shared';
import WorkflowWorkspace from '@/components/Dashboard/WorkflowWorkspace';
import OperationalWorkspaceHeader from '@/components/workspace/OperationalWorkspaceHeader';
import { useAuth } from '@/context/AuthContext';

export default function CounselorDashboard() {
  const { user } = useAuth();

  return (
    <RequireRole
      roles={['counselor', 'counsellor', 'follow_up_team', 'admin', 'tenant_admin', 'head_office_admin', 'manager', 'branch_manager']}
      fallbackHref="/tenant/dashboard"
    >
    <AppShell
      title="Counsellor Command Center"
      description="A live counselling workspace for intake ownership, follow-up execution, and conversion momentum."
    >
      <div className="space-y-6">
        <OperationalWorkspaceHeader
          branch={user?.branch?.name || 'Assigned branch'}
          description="This is a working queue for counsellors, not a passive dashboard. Stay focused on owned records, due conversations, and the next step that moves a client forward."
          filters={[
            { label: 'Ownership', value: 'My assigned records' },
            { label: 'Execution mode', value: 'Follow-up and conversion' },
            { label: 'Priority', value: 'Due today, overdue, next contact' },
          ]}
          nextActionDescription="Work overdue conversations first, then lock the next follow-up before finishing each client touchpoint."
          nextActionTitle="Close today’s outreach loop"
          primaryAction={{ href: '/tenant/follow-ups', label: 'Open follow-up queue' }}
          role={formatRoleLabel(user?.primaryRoleKey || user?.role)}
          tenant={user?.company?.name || 'Tenant workspace'}
          title="Counsellor Command Center"
        />
        <WorkflowWorkspace />
      </div>
    </AppShell>
    </RequireRole>
  );
}
