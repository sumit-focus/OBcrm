import React from 'react';
import Link from 'next/link';
import { StatusPill, formatCurrency, formatDate } from '@/components/app/shared';

interface PaymentTabProps {
  payments?: any[];
}

const PaymentTab: React.FC<PaymentTabProps> = ({ payments = [] }) => {
  return (
    <div className="bg-white rounded-xl border border-gray-100 p-6 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-bold text-gray-900">Payments</h3>
        <Link href="/tenant/cash-received" className="px-3 py-2 rounded-lg text-sm font-semibold bg-green-600 text-white hover:bg-green-700">
          Open Invoices
        </Link>
      </div>
      {payments.length === 0 ? (
        <p className="text-sm text-gray-500">No payments recorded for this profile.</p>
      ) : (
        <div className="space-y-3">
          {payments.map((p, idx) => (
            <div key={p._id || idx} className="border border-gray-100 rounded-lg p-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-gray-800">{p.reference || 'Payment'}</p>
                <p className="text-xs text-gray-500">Created {formatDate(p.createdAt)}</p>
                <p className="text-sm text-gray-600">{p.description || 'Operational invoice'}</p>
                <p className="text-xs text-gray-500">
                  Due {p.dueDate ? formatDate(p.dueDate) : 'Not set'}
                  {p.paidAt ? ` / Paid ${formatDate(p.paidAt)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 md:justify-end">
                <StatusPill tone={p.status || 'draft'}>{p.status || 'draft'}</StatusPill>
                <span className="text-sm font-bold text-green-700">
                  {formatCurrency(p.amount, p.amountCurrency || 'USD')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PaymentTab;
