'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BadgeDollarSign,
  Clock3,
  FileText,
  GraduationCap,
  NotebookPen,
  Sparkles,
} from 'lucide-react';
import ProfileHeader from '@/components/profile/ProfileHeader';
import ProfileTabs from '@/components/profile/ProfileTabs';
import PortalAccessPanel from '@/components/profile/PortalAccessPanel';
import OverviewTab from '@/components/profile/tabs/OverviewTab';
import CourseAiTab from '@/components/profile/tabs/CourseAiTab';
import ActivityLogTab from '@/components/profile/tabs/ActivityLogTab';
import VisitsCallsTab from '@/components/profile/tabs/VisitsCallsTab';
import NotesSection from '@/components/profile/tabs/NotesSection';
import FollowUpTab from '@/components/profile/tabs/FollowUpTab';
import ClassTestTab from '@/components/profile/tabs/ClassTestTab';
import PaymentTab from '@/components/profile/tabs/PaymentTab';
import DocumentsTab from '@/components/profile/tabs/DocumentsTab';
import ApplicationTab from '@/components/profile/tabs/ApplicationTab';
import { ErrorState, LoadingState } from '@/components/app/shared';
import { getFullProfile } from '@/lib/api/profile';

interface ClientProfileProps {
  id: string;
  type: 'lead' | 'student';
}

const ClientProfile: React.FC<ClientProfileProps> = ({ id, type }) => {
  const [activeTab, setActiveTab] = useState('Overview');
  const [profileData, setProfileData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchProfileData = async () => {
      try {
        setLoading(true);
        setError('');
        const res = await getFullProfile(id, type);
        if (res.success) {
          setProfileData(res.data);
        } else {
          setError('Profile data was not available for this record.');
        }
      } catch (requestError) {
        console.error('Error fetching profile data', requestError);
        setError('Failed to load the profile workspace.');
      } finally {
        setLoading(false);
      }
    };

    void fetchProfileData();
  }, [id, type]);

  const profileStatus =
    profileData?.profile?.status ||
    profileData?.leadRecord?.status ||
    profileData?.studentRecord?.status ||
    'new';
  const applicationCount = profileData?.applications?.length || 0;
  const paymentCount = profileData?.payments?.length || 0;
  const documentCount = profileData?.documents?.length || 0;

  const quickActions = useMemo(
    () => [
      {
        label: 'Follow-up queue',
        icon: Clock3,
        onClick: () => setActiveTab('Follow-up'),
      },
      {
        label: 'Course matching',
        icon: Sparkles,
        onClick: () => setActiveTab('Course AI'),
      },
      {
        label: 'Notes',
        icon: NotebookPen,
        onClick: () => setActiveTab('Notes'),
      },
      {
        label: type === 'student' ? 'Applications' : 'Lead workspace',
        icon: GraduationCap,
        href: type === 'student' ? '/tenant/applications' : `/tenant/leads/${id}`,
      },
      {
        label: 'Documents',
        icon: FileText,
        onClick: () => setActiveTab('Documents'),
      },
      {
        label: 'Finance',
        icon: BadgeDollarSign,
        href: '/tenant/cash-received',
      },
    ],
    [id, type]
  );

  const renderTabContent = () => {
    switch (activeTab) {
      case 'Overview':
        return <OverviewTab data={profileData} />;
      case 'Course AI':
        return <CourseAiTab clientId={id} clientType={type} profileData={profileData} />;
      case 'Activity Logs':
        return <ActivityLogTab logs={profileData.activityLogs} />;
      case 'Visits & Calls':
        return (
          <VisitsCallsTab
            visits={profileData.officeVisits}
            calls={profileData.callLogs}
            clientId={id}
            clientType={type}
          />
        );
      case 'Notes':
        return <NotesSection notes={profileData.notes} clientId={id} clientType={type} />;
      case 'Follow-up':
        return <FollowUpTab followUps={profileData.followUps || []} />;
      case 'Class / Test':
        return <ClassTestTab tests={profileData.testScores || []} />;
      case 'Payment':
        return <PaymentTab payments={profileData.payments || []} />;
      case 'Documents':
        return <DocumentsTab documents={profileData.documents || []} />;
      case 'Application':
        return <ApplicationTab applications={profileData.applications || []} />;
      default:
        return (
          <div className="ds-empty-panel">
            <h3 className="text-lg font-semibold text-slate-900">Module coming soon</h3>
            <p className="mt-2 text-sm text-slate-500">
              This workspace module has not been configured yet.
            </p>
          </div>
        );
    }
  };

  if (loading) {
    return <LoadingState label="Loading profile workspace..." />;
  }

  if (error) {
    return <ErrorState message={error} />;
  }

  if (!profileData) {
    return <ErrorState message="Profile data not found." />;
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <ProfileHeader profile={profileData.profile} type={type} clientId={id} />

      <div className="grid gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <section className="ds-surface">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
              Quick Actions
            </p>
            <div className="mt-4 space-y-2">
              {quickActions.map((action) =>
                action.href ? (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="flex items-center justify-between rounded-[1.1rem] border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-white"
                  >
                    <span className="inline-flex items-center gap-3">
                      <action.icon className="h-4 w-4 text-slate-500" />
                      {action.label}
                    </span>
                  </Link>
                ) : (
                  <button
                    key={action.label}
                    onClick={action.onClick}
                    type="button"
                    className="flex w-full items-center justify-between rounded-[1.1rem] border border-slate-200 bg-slate-50 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-white"
                  >
                    <span className="inline-flex items-center gap-3">
                      <action.icon className="h-4 w-4 text-slate-500" />
                      {action.label}
                    </span>
                  </button>
                )
              )}
            </div>
          </section>

          {type === 'student' ? (
            <PortalAccessPanel
              studentId={id}
              studentEmail={profileData?.profile?.email || profileData?.studentRecord?.email}
            />
          ) : null}

          <section className="ds-surface">
            <p className="text-[0.68rem] font-semibold uppercase tracking-[0.22em] text-slate-500">
              Workflow Snapshot
            </p>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">Status</span>
                <span className="font-semibold text-slate-900">
                  {String(profileStatus).replace(/_/g, ' ')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">Applications</span>
                <span className="font-semibold text-slate-900">{applicationCount}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">Invoices</span>
                <span className="font-semibold text-slate-900">{paymentCount}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">Documents</span>
                <span className="font-semibold text-slate-900">{documentCount}</span>
              </div>
            </div>
          </section>
        </aside>

        <div className="min-w-0 space-y-6">
          <ProfileTabs activeTab={activeTab} setActiveTab={setActiveTab} />
          <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
            {renderTabContent()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default ClientProfile;
