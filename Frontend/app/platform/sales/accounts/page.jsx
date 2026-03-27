'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Handshake, ReceiptText, Rocket, Users } from 'lucide-react';
import { InlineStats, SectionCard, SectionHeader } from '@/components/app/design-system';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatCurrency,
  formatDateTime,
} from '@/components/app/shared';
import { SalesWorkspaceNav, stageTone } from '@/components/platform/sales/shared';
import { salesAPI } from '@/services/api';

export default function PlatformSalesAccountsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accounts, setAccounts] = useState([]);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await salesAPI.listAccounts({ limit: 50 });
      setAccounts(Array.isArray(response.data?.data?.accounts) ? response.data.data.accounts : []);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load won accounts.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const stats = useMemo(
    () => [
      {
        label: 'Won Deals',
        value: accounts.length,
        helper: 'Commercial wins tracked in the account handoff queue',
      },
      {
        label: 'Tenant Created',
        value: accounts.filter((account) => account.tenantId).length,
        helper: 'Already attached to a live tenant',
      },
      {
        label: 'Billing Pending',
        value: accounts.filter((account) => account.billingStatus !== 'active').length,
        helper: 'Needs invoice or billing activation follow-through',
      },
      {
        label: 'Onboarding Pending',
        value: accounts.filter((account) => account.onboardingStatus !== 'completed').length,
        helper: 'Still moving through setup or handoff',
      },
    ],
    [accounts]
  );

  if (loading) {
    return <LoadingState label="Loading won-account handoffs..." />;
  }

  return (
    <div className="space-y-8">
      {error ? <ErrorState message={error} onRetry={loadAccounts} /> : null}

      <div>
        <p className="ds-eyebrow">Accounts</p>
        <h1 className="ds-title mt-2">Won deals to onboarding and billing</h1>
        <p className="ds-copy mt-2 max-w-4xl">
          This queue tracks every converted SaaS client from signed commercial win to tenant creation,
          invoice kickoff, onboarding ownership, and live account stewardship.
        </p>
      </div>

      <SalesWorkspaceNav />

      <InlineStats items={stats} />

      {!accounts.length ? (
        <EmptyState
          icon={Handshake}
          title="No converted accounts yet"
          description="Won opportunities will appear here automatically when the sales pipeline marks them as won."
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {accounts.map((account) => (
            <SectionCard key={account._id} className="p-6">
              <SectionHeader
                eyebrow={account.plan || 'plan pending'}
                title={account.salesLead?.companyName || 'Sales account'}
                description={`${account.salesLead?.contactPerson || 'Primary contact'} / ${account.salesLead?.email || 'No email'}`}
                actions={
                  <div className="flex flex-wrap gap-2">
                    <StatusPill tone={stageTone(account.onboardingStatus)}>
                      {account.onboardingStatus || 'pending'}
                    </StatusPill>
                    <StatusPill tone={stageTone(account.billingStatus)}>
                      {account.billingStatus || 'pending_setup'}
                    </StatusPill>
                  </div>
                }
              />

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Commercial snapshot
                  </p>
                  <p className="mt-3 text-lg font-semibold text-slate-900">
                    {formatCurrency(Number(account.contractValue || 0))}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Contract ends {account.contractEnd ? formatDateTime(account.contractEnd) : 'not set'}
                  </p>
                  <p className="mt-3 text-sm text-slate-500">
                    Proposal: {account.proposalId ? 'linked' : 'not linked'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                    Ownership
                  </p>
                  <p className="mt-3 text-sm text-slate-700">
                    Account manager: {account.accountManagerId?.name || 'Not assigned'}
                  </p>
                  <p className="mt-2 text-sm text-slate-700">
                    Onboarding manager: {account.onboardingManagerId?.name || 'Not assigned'}
                  </p>
                  <p className="mt-2 text-sm text-slate-700">
                    Sales owner: {account.salesLead?.assignedTo?.name || 'Not assigned'}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <StatusPill tone="draft">{account.plan || 'plan pending'}</StatusPill>
                {account.tenantId?.name ? <StatusPill tone="completed">{account.tenantId.name}</StatusPill> : null}
                {account.createInitialInvoice ? <StatusPill tone="pending">initial invoice enabled</StatusPill> : null}
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <Link
                  href={`/platform/sales/leads/${account.salesLeadId}`}
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Users className="h-4 w-4" />
                  Open lead
                </Link>

                {!account.tenantId ? (
                  <Link
                    href={`/platform/onboarding?salesAccountId=${account._id}`}
                    className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    <Rocket className="h-4 w-4" />
                    Launch tenant onboarding
                  </Link>
                ) : (
                  <Link
                    href={`/platform/tenants/${account.tenantId._id || account.tenantId.id}`}
                    className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
                  >
                    <Rocket className="h-4 w-4" />
                    Open tenant
                  </Link>
                )}

                {account.tenantBillingInvoiceId ? (
                  <Link
                    href={`/platform/tenants/${account.tenantId?._id || account.tenantId?.id || ''}?tab=billing`}
                    className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ReceiptText className="h-4 w-4" />
                    View billing handoff
                  </Link>
                ) : null}
              </div>
            </SectionCard>
          ))}
        </div>
      )}
    </div>
  );
}
