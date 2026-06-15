'use client';
/* eslint-disable react-hooks/exhaustive-deps */

import { useEffect, useMemo, useState } from 'react';
import { Ban, Plus, Send, Wallet } from 'lucide-react';
import AppShell from '@/components/app/app-shell';
import DataTable from '@/components/DataTable';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  StatusPill,
  formatCurrency,
  formatDate,
  formatRoleLabel,
} from '@/components/app/shared';
import OperationalWorkspaceHeader from '@/components/workspace/OperationalWorkspaceHeader';
import { invoiceAPI, studentAPI } from '@/services/api';
import { useAuth } from '@/context/AuthContext';
import { useConfirm } from '@/components/ConfirmProvider';

const defaultItem = () => ({ description: '', amount: '' });
const defaultPaymentForm = (invoice = null) => ({
  amount: invoice?.balanceAmount ? String(invoice.balanceAmount) : '',
  paymentMethod: invoice?.paymentMethod || 'bank_transfer',
  paidAt: '',
  reference: '',
  notes: '',
  installmentLabel: '',
});

const getInvoiceDescription = (invoice) => {
  const itemDescriptions = Array.isArray(invoice?.items)
    ? invoice.items
        .map((item) => item?.description)
        .filter(Boolean)
        .join(', ')
    : '';

  return itemDescriptions || invoice?.notes || 'No description recorded';
};

export default function InvoicesPage() {
  const { user } = useAuth();
  const confirm = useConfirm();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreatePanel, setShowCreatePanel] = useState(false);
  const [invoices, setInvoices] = useState([]);
  const [students, setStudents] = useState([]);
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState('all');
  const [saving, setSaving] = useState(false);
  const [activePaymentInvoiceId, setActivePaymentInvoiceId] = useState('');
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [paymentForm, setPaymentForm] = useState(defaultPaymentForm());
  const [form, setForm] = useState({
    studentId: '',
    dueDate: '',
    currency: 'USD',
    taxPercentage: 0,
    items: [defaultItem()],
    notes: '',
  });

  const isAllowed = ['super_admin', 'admin', 'accountant', 'head_office_admin', 'tenant_admin'].includes(user?.role);

  const subTotal = useMemo(
    () =>
      form.items.reduce(
        (total, item) => total + Number(item.amount || 0),
        0
      ),
    [form.items]
  );
  const totalAmount = useMemo(
    () => subTotal + (subTotal * Number(form.taxPercentage || 0)) / 100,
    [form.taxPercentage, subTotal]
  );
  const activePaymentInvoice = invoices.find((invoice) => invoice._id === activePaymentInvoiceId);
  const pendingInvoicesCount = invoices.filter((invoice) =>
    ['draft', 'sent', 'partially-paid', 'overdue'].includes(String(invoice.status || ''))
  ).length;
  const visibleInvoices = useMemo(
    () =>
      invoiceStatusFilter === 'all'
        ? invoices
        : invoices.filter((invoice) => String(invoice.status || '').toLowerCase() === invoiceStatusFilter),
    [invoiceStatusFilter, invoices]
  );

  const invoiceStats = useMemo(
    () => [
      {
        label: 'Open balance',
        value: formatCurrency(
          invoices.reduce((sum, invoice) => sum + Number(invoice.balanceAmount || 0), 0),
          invoices[0]?.currency || 'USD'
        ),
      },
      {
        label: 'Collected',
        value: formatCurrency(
          invoices.reduce((sum, invoice) => sum + Number(invoice.paidAmount || 0), 0),
          invoices[0]?.currency || 'USD'
        ),
      },
      {
        label: 'Partial / installment',
        value: invoices.filter((invoice) => invoice.status === 'partially-paid').length,
      },
      {
        label: 'Paid in full',
        value: invoices.filter((invoice) => invoice.status === 'paid').length,
      },
    ],
    [invoices]
  );

  const loadInvoices = async () => {
    if (!isAllowed) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const [invoiceResponse, studentResponse] = await Promise.all([
        invoiceAPI.getInvoices(),
        studentAPI.getAllStudents(1, 100),
      ]);

      setInvoices(invoiceResponse.data?.data || []);
      setStudents(studentResponse.data?.data?.students || []);
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to load invoices.'
      );
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    loadInvoices();
  }, [isAllowed]);

  const updateLineItem = (index, key, value) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [key]: value } : item
      ),
    }));
  };

  const createInvoice = async () => {
    const payloadItems = form.items
      .filter((item) => item.description.trim() && Number(item.amount) > 0)
      .map((item) => ({
        description: item.description.trim(),
        amount: Number(item.amount),
      }));

    if (!form.studentId || !form.dueDate || payloadItems.length === 0) {
      setError('Select a student, a due date, and at least one valid invoice item.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      await invoiceAPI.createInvoice({
        studentId: form.studentId,
        items: payloadItems,
        subTotal,
        taxPercentage: Number(form.taxPercentage || 0),
        totalAmount,
        currency: form.currency,
        dueDate: form.dueDate,
        notes: form.notes,
      });

      setForm({
        studentId: '',
        dueDate: '',
        currency: 'USD',
        taxPercentage: 0,
        items: [defaultItem()],
        notes: '',
      });
      setShowCreatePanel(false);
      await loadInvoices();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to create invoice.'
      );
    } finally {
      setSaving(false);
    }
  };

  const markAsPaid = async (invoiceId) => {
    try {
      await invoiceAPI.updateStatus(invoiceId, 'paid', 'bank_transfer');
      setActivePaymentInvoiceId('');
      await loadInvoices();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to mark invoice as paid.'
      );
    }
  };

  const voidInvoice = async (invoice) => {
    const ok = await confirm({
      title: `Void invoice ${invoice.invoiceNumber}?`,
      message:
        'Voiding this invoice cancels related pending or approved commissions for the same student or applicant. Already-paid commissions are kept and need a separate adjustment. This cannot be undone from the UI.',
      confirmText: 'Void invoice',
      cancelText: 'Keep invoice',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await invoiceAPI.voidInvoice(invoice._id);
      await loadInvoices();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to void invoice.'
      );
    }
  };

  const openPaymentPanel = (invoice) => {
    setActivePaymentInvoiceId((current) => (current === invoice._id ? '' : invoice._id));
    setPaymentForm(defaultPaymentForm(invoice));
  };

  const recordPayment = async () => {
    if (!activePaymentInvoice) {
      return;
    }

    const amount = Number(paymentForm.amount || 0);
    if (!amount || amount <= 0) {
      setError('Enter a valid payment amount before recording the payment.');
      return;
    }

    setPaymentSaving(true);
    setError('');

    try {
      await invoiceAPI.recordPayment(activePaymentInvoice._id, {
        amount,
        paymentMethod: paymentForm.paymentMethod,
        paidAt: paymentForm.paidAt || undefined,
        reference: paymentForm.reference,
        notes: paymentForm.notes,
        installmentLabel: paymentForm.installmentLabel,
      });
      setActivePaymentInvoiceId('');
      setPaymentForm(defaultPaymentForm());
      await loadInvoices();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to record invoice payment.'
      );
    } finally {
      setPaymentSaving(false);
    }
  };

  const sendInvoice = async (invoiceId) => {
    try {
      await invoiceAPI.sendEmail(invoiceId);
      await loadInvoices();
    } catch (requestError) {
      setError(
        requestError?.response?.data?.message ||
          requestError?.message ||
          'Failed to send invoice email.'
      );
    }
  };

  return (
    <AppShell
      title="Invoices"
      description="Generate invoices, send them, and update payment status against the deployed billing backend."
      actions={
        isAllowed ? (
          <button
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            onClick={() => setShowCreatePanel((current) => !current)}
            type="button"
          >
            <Plus className="h-4 w-4" />
            {showCreatePanel ? 'Hide creator' : 'Create invoice'}
          </button>
        ) : null
      }
    >
      {!isAllowed ? (
        <ErrorState message="This role does not have access to the invoice system." />
      ) : null}

      {isAllowed ? (
        <div className="space-y-6">
          <OperationalWorkspaceHeader
            branch={user?.branch?.name || 'All accessible branches'}
            description="Finance should operate as a live collections desk, not a report page. Keep billing scope, the main action, and the next cash-control move visible at all times."
            filters={[
              { label: 'Collections scope', value: 'Open balances and payment ledger' },
              { label: 'Invoice mode', value: showCreatePanel ? 'Invoice creation open' : 'Queue review' },
              { label: 'Payment status', value: `${pendingInvoicesCount} pending action` },
            ]}
            nextActionDescription="Settle overdue or partially paid invoices first, then record fresh payments so applications do not stall behind finance clearance."
            nextActionTitle={
              pendingInvoicesCount
                ? `Resolve ${pendingInvoicesCount} invoice${pendingInvoicesCount === 1 ? '' : 's'} awaiting action`
                : 'Create the next invoice or record a payment'
            }
            primaryAction={{
              label: showCreatePanel ? 'Close invoice creator' : 'Create invoice',
              onClick: () => setShowCreatePanel((current) => !current),
            }}
            role={formatRoleLabel(user?.primaryRoleKey || user?.role)}
            tenant={user?.company?.name || 'Tenant workspace'}
            title="Accountant Workspace"
          />

          {showCreatePanel ? (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="grid gap-4 md:grid-cols-4">
                <label className="block space-y-2 md:col-span-2">
                  <span className="text-sm font-semibold text-slate-700">Student</span>
                  <select
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        studentId: event.target.value,
                      }))
                    }
                    value={form.studentId}
                  >
                    <option value="">Select a student</option>
                    {students.map((student) => (
                      <option key={student._id} value={student._id}>
                        {student.fullName || student.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Due Date</span>
                  <input
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        dueDate: event.target.value,
                      }))
                    }
                    type="date"
                    value={form.dueDate}
                  />
                </label>

                <label className="block space-y-2">
                  <span className="text-sm font-semibold text-slate-700">Tax %</span>
                  <input
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        taxPercentage: event.target.value,
                      }))
                    }
                    type="number"
                    value={form.taxPercentage}
                  />
                </label>
              </div>

              <label className="mt-4 block space-y-2">
                <span className="text-sm font-semibold text-slate-700">Invoice Notes</span>
                <textarea
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      notes: event.target.value,
                    }))
                  }
                  placeholder="Visible accounting context such as service charge, tuition booking, or visa processing fee."
                  rows={3}
                  value={form.notes}
                />
              </label>

              <div className="mt-6 space-y-4">
                {form.items.map((item, index) => (
                  <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_180px_auto]" key={index}>
                    <input
                      className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
                      onChange={(event) =>
                        updateLineItem(index, 'description', event.target.value)
                      }
                      placeholder="Line item description"
                      value={item.description}
                    />
                    <input
                      className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none"
                      onChange={(event) =>
                        updateLineItem(index, 'amount', event.target.value)
                      }
                      placeholder="Amount"
                      type="number"
                      value={item.amount}
                    />
                    <button
                      className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          items:
                            current.items.length === 1
                              ? [defaultItem()]
                              : current.items.filter((_, itemIndex) => itemIndex !== index),
                        }))
                      }
                      type="button"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <button
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  onClick={() =>
                    setForm((current) => ({
                      ...current,
                      items: [...current.items, defaultItem()],
                    }))
                  }
                  type="button"
                >
                  Add line item
                </button>

                <div className="text-right">
                  <p className="text-sm text-slate-500">
                    Subtotal: {formatCurrency(subTotal, form.currency)}
                  </p>
                  <p className="text-lg font-semibold text-slate-900">
                    Total: {formatCurrency(totalAmount, form.currency)}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  onClick={() => setShowCreatePanel(false)}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={saving}
                  onClick={createInvoice}
                  type="button"
                >
                  {saving ? 'Creating...' : 'Create invoice'}
                </button>
              </div>
            </section>
          ) : null}

          {loading ? <LoadingState label="Loading invoices..." /> : null}
          {!loading && error ? <ErrorState message={error} onRetry={loadInvoices} /> : null}

          {!loading && !error ? (
            <>
              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {invoiceStats.map((item) => (
                  <div
                    className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"
                    key={item.label}
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                      {item.label}
                    </p>
                    <p className="mt-3 text-2xl font-semibold text-slate-900">{item.value}</p>
                  </div>
                ))}
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                {invoices.length === 0 ? (
                  <EmptyState
                    description="Create the first invoice to enable the billing flow from frontend through PDF/email delivery."
                    title="No invoices yet"
                  />
                ) : (
                  <div className="space-y-6">
                    <DataTable
                      title="Invoice ledger"
                      description="Filter, export, and action invoices without leaving the finance workspace."
                      data={visibleInvoices}
                      rowKey={(row) => row._id}
                      pageSize={8}
                      exportFileName="tenant-invoices"
                      searchPlaceholder="Search invoice number, student, description, status, or payment mode"
                      searchKeys={[
                        (row) => row.invoiceNumber,
                        (row) => getInvoiceDescription(row),
                        (row) => row.studentId?.fullName || row.studentId?.name,
                        (row) => row.status,
                        (row) => row.paymentMethod,
                      ]}
                      toolbar={
                        <select
                          className="ds-field min-w-[180px]"
                          value={invoiceStatusFilter}
                          onChange={(event) => setInvoiceStatusFilter(event.target.value)}
                        >
                          <option value="all">All statuses</option>
                          <option value="draft">Draft</option>
                          <option value="sent">Sent</option>
                          <option value="partially-paid">Partially paid</option>
                          <option value="paid">Paid</option>
                          <option value="overdue">Overdue</option>
                          <option value="void">Void</option>
                        </select>
                      }
                      columns={[
                        {
                          id: 'invoice',
                          header: 'Invoice',
                          sortValue: (row) => row.invoiceNumber,
                          cell: (row) => (
                            <div>
                              <p className="font-semibold text-slate-900">{row.invoiceNumber}</p>
                              <p className="mt-1 text-xs text-slate-500">
                                {row.payments?.length || 0} payment entries
                              </p>
                            </div>
                          ),
                        },
                        {
                          id: 'description',
                          header: 'Description',
                          sortValue: (row) => getInvoiceDescription(row),
                          cell: (row) => <div className="max-w-[280px]">{getInvoiceDescription(row)}</div>,
                        },
                        {
                          id: 'student',
                          header: 'Student',
                          sortValue: (row) => row.studentId?.fullName || row.studentId?.name || '',
                          cell: (row) => row.studentId?.fullName || row.studentId?.name || 'Unknown student',
                        },
                        {
                          id: 'total',
                          header: 'Financials',
                          sortValue: (row) => Number(row.totalAmount || 0),
                          cell: (row) => (
                            <div className="space-y-1 text-sm">
                              <p className="text-slate-700">
                                Total: {formatCurrency(row.totalAmount, row.currency)}
                              </p>
                              <p className="text-emerald-700">
                                Paid: {formatCurrency(row.paidAmount || 0, row.currency)}
                              </p>
                              <p className="font-semibold text-amber-700">
                                Balance: {formatCurrency(row.balanceAmount || 0, row.currency)}
                              </p>
                            </div>
                          ),
                        },
                        {
                          id: 'dueDate',
                          header: 'Due',
                          sortValue: (row) => row.dueDate || '',
                          cell: (row) => (
                            <div className="space-y-1 text-sm text-slate-600">
                              <p>{row.dueDate ? formatDate(row.dueDate) : 'Not set'}</p>
                              <p>{row.paymentMethod || 'Payment mode not recorded'}</p>
                            </div>
                          ),
                        },
                        {
                          id: 'status',
                          header: 'Status',
                          sortValue: (row) => row.status,
                          cell: (row) => (
                            <div className="space-y-2">
                              <StatusPill tone={row.status}>{row.status}</StatusPill>
                              {row.lastPaymentAt ? (
                                <p className="text-xs text-slate-500">
                                  Last payment {formatDate(row.lastPaymentAt)}
                                </p>
                              ) : null}
                            </div>
                          ),
                        },
                        {
                          id: 'actions',
                          header: 'Actions',
                          sortable: false,
                          cell: (row) => (
                            <div className="flex flex-wrap gap-2">
                              <button
                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                onClick={() => sendInvoice(row._id)}
                                type="button"
                              >
                                <Send className="h-4 w-4" />
                                Send
                              </button>
                              {row.status !== 'paid' && row.status !== 'void' ? (
                                <>
                                  <button
                                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                    onClick={() => openPaymentPanel(row)}
                                    type="button"
                                  >
                                    <Wallet className="h-4 w-4" />
                                    Record payment
                                  </button>
                                  <button
                                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
                                    onClick={() => markAsPaid(row._id)}
                                    type="button"
                                  >
                                    <Wallet className="h-4 w-4" />
                                    Settle balance
                                  </button>
                                  {Number(row.paidAmount || 0) <= 0 ? (
                                    <button
                                      className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
                                      onClick={() => voidInvoice(row)}
                                      type="button"
                                    >
                                      <Ban className="h-4 w-4" />
                                      Void
                                    </button>
                                  ) : null}
                                </>
                              ) : null}
                            </div>
                          ),
                        },
                      ]}
                      actions={
                        <button
                          type="button"
                          onClick={loadInvoices}
                          className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                        >
                          Refresh
                        </button>
                      }
                    />

                    {activePaymentInvoice ? (
                      <section className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                              Payment Ledger
                            </p>
                            <h3 className="mt-2 text-xl font-semibold text-slate-900">
                              {activePaymentInvoice.invoiceNumber}
                            </h3>
                            <p className="mt-1 text-sm text-slate-500">
                              {getInvoiceDescription(activePaymentInvoice)}
                            </p>
                          </div>
                          <button
                            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-white"
                            onClick={() => setActivePaymentInvoiceId('')}
                            type="button"
                          >
                            Close
                          </button>
                        </div>

                        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                          <label className="block space-y-2">
                            <span className="text-sm font-semibold text-slate-700">Amount</span>
                            <input
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none"
                              onChange={(event) =>
                                setPaymentForm((current) => ({
                                  ...current,
                                  amount: event.target.value,
                                }))
                              }
                              type="number"
                              value={paymentForm.amount}
                            />
                          </label>
                          <label className="block space-y-2">
                            <span className="text-sm font-semibold text-slate-700">Payment Mode</span>
                            <select
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none"
                              onChange={(event) =>
                                setPaymentForm((current) => ({
                                  ...current,
                                  paymentMethod: event.target.value,
                                }))
                              }
                              value={paymentForm.paymentMethod}
                            >
                              <option value="bank_transfer">Bank transfer</option>
                              <option value="cash">Cash</option>
                              <option value="card">Card</option>
                              <option value="online_gateway">Online gateway</option>
                              <option value="cheque">Cheque</option>
                              <option value="other">Other</option>
                            </select>
                          </label>
                          <label className="block space-y-2">
                            <span className="text-sm font-semibold text-slate-700">Paid Date</span>
                            <input
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none"
                              onChange={(event) =>
                                setPaymentForm((current) => ({
                                  ...current,
                                  paidAt: event.target.value,
                                }))
                              }
                              type="date"
                              value={paymentForm.paidAt}
                            />
                          </label>
                          <label className="block space-y-2">
                            <span className="text-sm font-semibold text-slate-700">Reference</span>
                            <input
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none"
                              onChange={(event) =>
                                setPaymentForm((current) => ({
                                  ...current,
                                  reference: event.target.value,
                                }))
                              }
                              placeholder="Transaction / voucher no."
                              value={paymentForm.reference}
                            />
                          </label>
                          <label className="block space-y-2">
                            <span className="text-sm font-semibold text-slate-700">Installment Label</span>
                            <input
                              className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none"
                              onChange={(event) =>
                                setPaymentForm((current) => ({
                                  ...current,
                                  installmentLabel: event.target.value,
                                }))
                              }
                              placeholder="Installment 1"
                              value={paymentForm.installmentLabel}
                            />
                          </label>
                        </div>

                        <label className="mt-4 block space-y-2">
                          <span className="text-sm font-semibold text-slate-700">Notes</span>
                          <textarea
                            className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none"
                            onChange={(event) =>
                              setPaymentForm((current) => ({
                                ...current,
                                notes: event.target.value,
                              }))
                            }
                            placeholder="Optional accounting notes for this installment or payment record."
                            rows={3}
                            value={paymentForm.notes}
                          />
                        </label>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                          <div className="text-sm text-slate-600">
                            Balance remaining:{' '}
                            <span className="font-semibold text-slate-900">
                              {formatCurrency(
                                activePaymentInvoice.balanceAmount || 0,
                                activePaymentInvoice.currency
                              )}
                            </span>
                          </div>
                          <button
                            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                            disabled={paymentSaving}
                            onClick={recordPayment}
                            type="button"
                          >
                            {paymentSaving ? 'Saving payment...' : 'Record payment'}
                          </button>
                        </div>

                        {activePaymentInvoice.payments?.length ? (
                          <div className="mt-6 overflow-x-auto">
                            <table className="w-full min-w-[720px] text-left">
                              <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.2em] text-slate-500">
                                <tr>
                                  <th className="pb-3">Date</th>
                                  <th className="pb-3">Amount</th>
                                  <th className="pb-3">Mode</th>
                                  <th className="pb-3">Reference</th>
                                  <th className="pb-3">Installment</th>
                                  <th className="pb-3">Notes</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100">
                                {activePaymentInvoice.payments.map((payment) => (
                                  <tr key={payment._id || `${payment.paidAt}-${payment.amount}`}>
                                    <td className="py-3 text-sm text-slate-600">
                                      {payment.paidAt ? formatDate(payment.paidAt) : 'Not set'}
                                    </td>
                                    <td className="py-3 text-sm font-semibold text-emerald-700">
                                      {formatCurrency(payment.amount, activePaymentInvoice.currency)}
                                    </td>
                                    <td className="py-3 text-sm text-slate-600">
                                      {payment.paymentMethod || 'Not recorded'}
                                    </td>
                                    <td className="py-3 text-sm text-slate-600">
                                      {payment.reference || 'N/A'}
                                    </td>
                                    <td className="py-3 text-sm text-slate-600">
                                      {payment.installmentLabel || 'One-off'}
                                    </td>
                                    <td className="py-3 text-sm text-slate-600">
                                      {payment.notes || 'No notes'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : null}
                      </section>
                    ) : null}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      ) : null}
    </AppShell>
  );
}
