import React from 'react';
import Link from 'next/link';
import { StatusPill, formatDateTime } from '@/components/app/shared';

interface FollowUpTabProps {
  followUps?: any[];
}

const FollowUpTab: React.FC<FollowUpTabProps> = ({ followUps = [] }) => {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-900">Follow-ups</h3>
        <Link href="/follow-ups" className="px-3 py-2 rounded-lg text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800">
          Schedule Follow-up
        </Link>
      </div>
      {followUps.length === 0 ? (
        <p className="text-sm text-gray-500">No follow-ups recorded for this profile.</p>
      ) : (
        <div className="space-y-3">
          {followUps.map((f, idx) => (
            <div key={f._id || idx} className="border border-gray-100 rounded-lg p-4 flex flex-col gap-3 md:flex-row md:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-800">{f.type || 'Follow-up'}</p>
                <p className="text-xs text-gray-500">{formatDateTime(f.scheduledAt)}</p>
                <p className="text-sm text-gray-600">{f.notes || 'No follow-up note captured.'}</p>
                {f.completionNotes ? (
                  <p className="text-xs text-gray-500">Completion: {f.completionNotes}</p>
                ) : null}
                {f.nextFollowUpDate ? (
                  <p className="text-xs text-gray-500">
                    Next action due {formatDateTime(f.nextFollowUpDate)}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2 md:justify-end">
                {f.outcomeType ? (
                  <StatusPill tone={f.outcomeType}>{String(f.outcomeType).replace(/_/g, ' ')}</StatusPill>
                ) : null}
                <StatusPill tone={f.status || 'pending'}>{f.status || 'pending'}</StatusPill>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default FollowUpTab;
