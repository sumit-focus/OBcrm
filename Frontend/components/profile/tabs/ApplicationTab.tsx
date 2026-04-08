import React from 'react';
import Link from 'next/link';
import { StatusPill, formatDate } from '@/components/app/shared';

interface ApplicationTabProps {
  applications?: any[];
}

const ApplicationTab: React.FC<ApplicationTabProps> = ({ applications = [] }) => {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-900">Applications</h3>
        <Link href="/applications" className="px-3 py-2 rounded-lg text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700">
          Open Application Board
        </Link>
      </div>
      {applications.length === 0 ? (
        <p className="text-sm text-gray-500">No applications created yet.</p>
      ) : (
        <div className="space-y-3">
          {applications.map((a, idx) => (
            <div key={a._id || idx} className="border border-gray-100 rounded-lg p-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-800">{a.universityName || a.institution || 'Institution'}</p>
                <p className="text-sm text-gray-600">{a.courseName || a.course || 'Course not set'}</p>
                <p className="text-xs text-gray-500">
                  {a.country || 'Country not set'}
                  {a.intake?.month ? ` / ${a.intake.month}` : ''}
                  {a.intake?.year ? ` ${a.intake.year}` : ''}
                </p>
                <p className="text-xs text-gray-500">
                  Officer: {a.assignedOfficer?.name || 'Unassigned'} / Docs {a.documents?.length || 0}
                </p>
                <p className="text-xs text-gray-500">
                  Fee: {a.applicationFee?.status || 'pending'} / Updated {formatDate(a.updatedAt || a.createdAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 md:justify-end">
                {a.isFinalChoice ? (
                  <StatusPill tone="completed">final course</StatusPill>
                ) : null}
                <StatusPill tone={a.applicationFee?.status || 'pending'}>
                  fee {a.applicationFee?.status || 'pending'}
                </StatusPill>
                <StatusPill tone={a.status || 'draft'}>{a.status || 'draft'}</StatusPill>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default ApplicationTab;
