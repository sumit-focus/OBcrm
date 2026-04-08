import React from 'react';
import Link from 'next/link';
import { StatusPill, formatDate } from '@/components/app/shared';

interface DocumentsTabProps {
  documents?: any[];
}

const DocumentsTab: React.FC<DocumentsTabProps> = ({ documents = [] }) => {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-900">Documents</h3>
        <Link href="/applications" className="px-3 py-2 rounded-lg text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800">
          Application Workspace
        </Link>
      </div>
      {documents.length === 0 ? (
        <p className="text-sm text-gray-500">No documents uploaded.</p>
      ) : (
        <div className="space-y-3">
          {documents.map((d, idx) => (
            <div key={d._id || idx} className="border border-gray-100 rounded-lg p-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-800">{d.name || 'Document'}</p>
                <p className="text-xs text-gray-500">{d.type || d.source || 'Document feed item'}</p>
                {d.notes ? <p className="text-sm text-gray-600">{d.notes}</p> : null}
              </div>
              <div className="flex flex-wrap items-center gap-3 md:justify-end">
                <StatusPill tone={d.status || 'pending'}>{d.status || 'pending'}</StatusPill>
                <span className="text-xs text-gray-500">{formatDate(d.createdAt)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DocumentsTab;
