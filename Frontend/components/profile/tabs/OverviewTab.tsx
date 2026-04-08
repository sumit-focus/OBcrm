import React from 'react';
import { StatusPill, formatDateTime } from '@/components/app/shared';

interface OverviewTabProps {
  data: any;
}

const OverviewTab: React.FC<OverviewTabProps> = ({ data }) => {
  const {
    profile,
    leadRecord,
    studentRecord,
    academicProfile,
    testScores,
    careerInterest,
    followUps,
    applications,
    payments,
    documents,
    courseRecommendations,
  } = data;
  const activeRecord = profile?.leadId ? studentRecord || profile : leadRecord || profile;
  const sortedFollowUps = [...(followUps || [])].sort(
    (left, right) =>
      new Date(left?.scheduledAt || 0).getTime() - new Date(right?.scheduledAt || 0).getTime()
  );
  const nextFollowUp = sortedFollowUps.find((item) =>
    ['pending', 'overdue'].includes(String(item?.status || '').toLowerCase())
  );
  const shortlistedCourses = (courseRecommendations || []).filter(
    (item: any) => item?.isShortlisted
  );
  const finalSelectedApplication = (applications || []).find((item: any) => item?.isFinalChoice);
  const ownerName =
    activeRecord?.primaryAssigneeId?.name ||
    activeRecord?.assignedCounsellor?.name ||
    activeRecord?.assignedCounselor?.name ||
    activeRecord?.assignedTo?.name ||
    'Unassigned';
  const createdByName = activeRecord?.createdByUser?.name || 'System';
  const branchName = activeRecord?.branchId?.name || activeRecord?.branchName || 'Main Branch';
  const profileStatus = activeRecord?.status || 'new';
  const lastInvoice = payments?.[0] || null;

  const renderCard = (title: string, value: string | React.ReactNode, subtitle?: string) => (
    <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex flex-col gap-1 hover:shadow-md transition-shadow">
      <span className="text-xs font-semibold text-gray-500 uppercase tracking-widest">{title}</span>
      <span className="text-lg font-bold text-gray-900">{value || 'N/A'}</span>
      {subtitle && <span className="text-xs text-gray-400 mt-1">{subtitle}</span>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {renderCard("Country Interest", careerInterest?.preferredCountries?.join(', '), "Target study destination")}
        {renderCard("Primary Owner", ownerName, "Current workflow owner")}
        {renderCard("Created By", createdByName, "Original intake owner")}
        {renderCard("Branch", branchName, "Registered office")}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-widest">Profile Stage</span>
          <div className="mt-3">
            <StatusPill tone={profileStatus}>{String(profileStatus).replace(/_/g, ' ')}</StatusPill>
          </div>
        </div>
        {renderCard("Next Follow-up", nextFollowUp ? formatDateTime(nextFollowUp.scheduledAt) : 'No future follow-up', nextFollowUp ? nextFollowUp.notes || 'Pending action' : 'Schedule the next action')}
        {renderCard("Applications", String(applications?.length || 0), "Active applications linked")}
        {renderCard("Shortlisted Courses", String(shortlistedCourses.length || 0), "Course AI shortlisted options")}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-gray-50 px-5 py-4 border-b border-gray-100 flex justify-between items-center">
            <h3 className="font-semibold text-gray-800 flex items-center gap-2">
              <svg className="w-5 h-5 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
              Academic Summary
            </h3>
            <button className="text-blue-600 text-sm hover:underline">Edit</button>
          </div>
          <div className="p-5 space-y-4">
            {academicProfile ? (
              <>
                <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                  <span className="text-gray-500 text-sm">Level</span>
                  <span className="font-medium text-gray-900">{academicProfile.qualificationLevel}</span>
                </div>
                <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                  <span className="text-gray-500 text-sm">Institution</span>
                  <span className="font-medium text-sm text-gray-900 line-clamp-1 max-w-[200px] text-right" title={academicProfile.institutionName}>{academicProfile.institutionName}</span>
                </div>
                <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                  <span className="text-gray-500 text-sm">Score</span>
                  <span className="font-medium text-green-600 bg-green-50 px-2 py-0.5 rounded text-sm">{academicProfile.academicScore} {academicProfile.gradingType}</span>
                </div>
                <div className="flex justify-between items-center border-b border-gray-50 pb-2">
                  <span className="text-gray-500 text-sm">Gap / Backlogs</span>
                  <span className="font-medium text-gray-900 text-sm">{academicProfile.studyGap} yrs gap / {academicProfile.backlogCount} backlogs</span>
                </div>
              </>
            ) : (
              <p className="text-sm text-gray-500 text-center py-4">No academic data added yet.</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-gray-50 px-5 py-4 border-b border-gray-100 flex justify-between items-center">
            <h3 className="font-semibold text-gray-800 flex items-center gap-2">
              <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" /></svg>
              Test Scores
            </h3>
            <button className="text-blue-600 text-sm hover:underline">Add</button>
          </div>
          <div className="p-5 space-y-3">
            {testScores && testScores.length > 0 ? (
              testScores.map((ts: any, idx: number) => (
                <div key={idx} className="bg-purple-50 rounded-lg p-3 border border-purple-100 flex justify-between items-center">
                  <div className="flex flex-col">
                    <span className="font-bold text-purple-900">{ts.testType}</span>
                    <span className="text-xs text-purple-600">Taken: {new Date(ts.testDate).toLocaleDateString()}</span>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-black text-purple-700">{ts.overallScore}</div>
                    <span className="text-xs text-purple-500 uppercase font-semibold tracking-wide">Overall</span>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-gray-500 text-center py-4">No test scores recorded.</p>
            )}
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-gray-500">Workflow Snapshot</h3>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Lead source</span>
              <span className="font-semibold text-gray-900">{activeRecord?.source || 'Manual'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Interested course</span>
              <span className="font-semibold text-gray-900">{activeRecord?.interestedCourse || 'Not set'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Preferred level</span>
              <span className="font-semibold text-gray-900">{activeRecord?.preferredStudyLevel || activeRecord?.courseLevel || 'Not set'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Budget</span>
              <span className="font-semibold text-gray-900">{activeRecord?.budget ? `${activeRecord.budget}` : 'Not set'}</span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-gray-500">Applications And Finance</h3>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Applications</span>
              <span className="font-semibold text-gray-900">{applications?.length || 0}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Documents</span>
              <span className="font-semibold text-gray-900">{documents?.length || 0}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Invoices</span>
              <span className="font-semibold text-gray-900">{payments?.length || 0}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Latest invoice</span>
              <span className="font-semibold text-gray-900">{lastInvoice?.status || 'No invoice yet'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Final course</span>
              <span className="font-semibold text-gray-900">
                {finalSelectedApplication
                  ? `${finalSelectedApplication.courseName || 'Course'} / ${finalSelectedApplication.universityName || 'Institution'}`
                  : 'Not selected yet'}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
          <h3 className="text-sm font-semibold uppercase tracking-widest text-gray-500">Counselling Context</h3>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Desired level</span>
              <span className="font-semibold text-gray-900">{careerInterest?.desiredLevel || 'Not set'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Target programs</span>
              <span className="font-semibold text-gray-900">{careerInterest?.targetPrograms?.length || 0}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Tests recorded</span>
              <span className="font-semibold text-gray-900">{testScores?.length || 0}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-gray-500">Latest action</span>
              <span className="font-semibold text-gray-900">{nextFollowUp?.notes || data?.notes?.[0]?.content || 'No recent action'}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OverviewTab;
