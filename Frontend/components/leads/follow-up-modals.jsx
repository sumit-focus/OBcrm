'use client';

import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';

const FOLLOW_UP_METHODS = [
  { value: 'call', label: 'Call' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'in_person', label: 'In-person' },
  { value: 'other', label: 'Other' },
];

const FOLLOW_UP_ACTIONS = [
  {
    value: 'next_followup',
    label: 'Schedule Next Follow-up',
    detail: 'Complete this touchpoint and lock the next conversation immediately.',
  },
  {
    value: 'change_stage',
    label: 'Change Lead Stage',
    detail: 'Advance the lead to the next stage after recording the outcome.',
  },
  {
    value: 'convert_to_student',
    label: 'Convert to Student',
    detail: 'Promote the lead into the student workflow once the outcome is confirmed.',
  },
  {
    value: 'mark_cold',
    label: 'Mark Cold',
    detail: 'Pause the active cycle while keeping the record ready for reactivation.',
  },
  {
    value: 'mark_lost',
    label: 'Mark Lost',
    detail: 'Close the lead with a clear loss reason for reporting and handoff clarity.',
  },
];

const overlayClassName =
  'fixed inset-0 z-50 overflow-y-auto bg-slate-950/45 p-4 backdrop-blur-sm';

const panelClassName =
  'mx-auto my-6 w-full max-w-2xl overflow-y-auto rounded-[2rem] border border-slate-200 bg-white p-6 shadow-[0_30px_80px_rgba(15,23,42,0.18)] max-h-[calc(100vh-3rem)]';

const inputClassName = 'ds-field w-full';

function ModalFrame({ title, description, onClose, children }) {
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  return (
    <div className={overlayClassName}>
      <div className={panelClassName}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-xl font-semibold text-slate-950">{title}</h3>
            {description ? <p className="mt-2 text-sm text-slate-500">{description}</p> : null}
          </div>
          <button
            aria-label="Close follow-up modal"
            type="button"
            onClick={onClose}
            className="ds-button-ghost rounded-2xl p-2 text-slate-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, required, children, hint }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-semibold text-slate-700">
        {label} {required ? <span className="text-rose-500">*</span> : null}
      </span>
      {children}
      {hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function ScheduleFollowUpModal({
  open,
  leadName,
  onClose,
  onSubmit,
  submitting = false,
  initialValue,
}) {
  const [form, setForm] = useState({
    scheduledAt: '',
    type: 'call',
    notes: '',
  });
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setForm({
        scheduledAt: initialValue?.scheduledAt || '',
        type: initialValue?.type || 'call',
        notes: initialValue?.notes || '',
      });
      setError('');
    }
  }, [initialValue, open]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.scheduledAt) {
      setError('Follow-up date and time is required.');
      return;
    }

    setError('');
    await onSubmit?.(form);
  };

  return (
    <ModalFrame
      title="Schedule Follow-up"
      description={leadName ? `Set the next touchpoint for ${leadName}.` : 'Set the next follow-up.'}
      onClose={onClose}
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Date & Time" required>
            <input
              type="datetime-local"
              value={form.scheduledAt}
              onChange={(event) => setForm((current) => ({ ...current, scheduledAt: event.target.value }))}
              className={inputClassName}
            />
          </Field>
          <Field label="Method">
            <select
              value={form.type}
              onChange={(event) => setForm((current) => ({ ...current, type: event.target.value }))}
              className={inputClassName}
            >
              {FOLLOW_UP_METHODS.map((method) => (
                <option key={method.value} value={method.value}>
                  {method.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Notes">
          <textarea
            rows={4}
            value={form.notes}
            onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
            className={inputClassName}
            placeholder="Add context for the upcoming conversation."
          />
        </Field>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="ds-button-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="ds-button-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Saving...' : 'Schedule Follow-up'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function CompleteFollowUpModal({
  open,
  followUp,
  leadName,
  counsellorName,
  leadStageOptions = [],
  onClose,
  onSubmit,
  submitting = false,
}) {
  const [form, setForm] = useState({
    actionType: 'next_followup',
    notes: '',
    nextFollowUpDate: '',
    stage: '',
    lostReasonLabel: '',
    followUpMethod: 'call',
    followUpTime: '',
  });
  const [error, setError] = useState('');

  const defaultMethod = useMemo(() => followUp?.type || 'call', [followUp?.type]);

  useEffect(() => {
    if (open) {
      setForm({
        actionType: 'next_followup',
        notes: '',
        nextFollowUpDate: '',
        stage: '',
        lostReasonLabel: '',
        followUpMethod: defaultMethod,
        followUpTime: '',
      });
      setError('');
    }
  }, [defaultMethod, open]);

  if (!open || !followUp) {
    return null;
  }

  const requiresNextDate = form.actionType === 'next_followup';
  const requiresStage = form.actionType === 'change_stage';
  const requiresLostReason = form.actionType === 'mark_lost';
  const selectedAction =
    FOLLOW_UP_ACTIONS.find((action) => action.value === form.actionType) || FOLLOW_UP_ACTIONS[0];

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.notes.trim()) {
      setError('Notes are required before completing a follow-up.');
      return;
    }

    if (requiresNextDate && !form.nextFollowUpDate) {
      setError('Next follow-up date is required for this outcome.');
      return;
    }

    if (requiresStage && !form.stage) {
      setError('Select the next lead stage before completing the follow-up.');
      return;
    }

    if (requiresLostReason && !form.lostReasonLabel.trim()) {
      setError('A lost reason is required when marking the lead as lost.');
      return;
    }

    setError('');
    await onSubmit?.(form);
  };

  return (
    <ModalFrame
      title="Complete Follow-up"
      description={
        leadName
          ? `Record the result for ${leadName}. Completing a follow-up always requires notes and one explicit next action.`
          : 'Record the follow-up outcome.'
      }
      onClose={onClose}
    >
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div className="grid gap-4 rounded-3xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Scheduled</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">
              {new Date(followUp.scheduledAt).toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Current Method</p>
            <p className="mt-2 text-sm font-semibold capitalize text-slate-900">
              {String(followUp.type || 'call').replace(/_/g, ' ')}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Counsellor</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">{counsellorName || 'Auto-filled'}</p>
          </div>
        </div>

        {error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : null}

        <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                Mandatory Next Action
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Completing a follow-up always requires one explicit operational outcome.
              </p>
            </div>
            <div className="rounded-full bg-white px-3 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-slate-600 ring-1 ring-slate-200">
              Selected: {selectedAction.label}
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {FOLLOW_UP_ACTIONS.map((option) => {
              const selected = option.value === form.actionType;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setForm((current) => ({ ...current, actionType: option.value }))}
                  className={`rounded-2xl border px-4 py-4 text-left transition ${
                    selected
                      ? 'border-slate-900 bg-slate-900 text-white shadow-lg'
                      : 'border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-semibold">{option.label}</p>
                  <p className={`mt-2 text-sm leading-6 ${selected ? 'text-slate-200' : 'text-slate-500'}`}>
                    {option.detail}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Follow-up Method">
            <select
              value={form.followUpMethod}
              onChange={(event) => setForm((current) => ({ ...current, followUpMethod: event.target.value }))}
              className={inputClassName}
            >
              {FOLLOW_UP_METHODS.map((method) => (
                <option key={method.value} value={method.value}>
                  {method.label}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Next Follow-up Date"
            required={requiresNextDate}
            hint={
              requiresNextDate
                ? 'Required when the next action is to schedule another follow-up.'
                : ''
            }
          >
            <input
              type="datetime-local"
              value={form.nextFollowUpDate}
              onChange={(event) => setForm((current) => ({ ...current, nextFollowUpDate: event.target.value }))}
              className={inputClassName}
            />
          </Field>
          <Field
            label="Next Lead Stage"
            required={requiresStage}
            hint={requiresStage ? 'Pick the stage that should own the lead after this conversation.' : ''}
          >
            <select
              value={form.stage}
              onChange={(event) => setForm((current) => ({ ...current, stage: event.target.value }))}
              className={inputClassName}
              disabled={!requiresStage}
            >
              <option value="">Select a stage</option>
              {leadStageOptions.map((stage) => (
                <option key={stage.key} value={stage.key}>
                  {stage.label || stage.name || stage.key}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Follow-up Time">
            <input
              type="time"
              value={form.followUpTime}
              onChange={(event) => setForm((current) => ({ ...current, followUpTime: event.target.value }))}
              className={inputClassName}
            />
          </Field>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-4 text-sm text-sky-900">
          <p className="font-semibold">{selectedAction.label}</p>
          <p className="mt-2 leading-6">{selectedAction.detail}</p>
          {requiresNextDate ? (
            <p className="mt-2 text-sky-700">A next follow-up date is required before saving.</p>
          ) : null}
          {requiresStage ? (
            <p className="mt-2 text-sky-700">A new stage must be selected to complete this outcome.</p>
          ) : null}
          {requiresLostReason ? (
            <p className="mt-2 text-sky-700">A lost reason is required for reporting and audit clarity.</p>
          ) : null}
        </div>

        {requiresLostReason ? (
          <Field label="Lost Reason" required>
            <input
              value={form.lostReasonLabel}
              onChange={(event) =>
                setForm((current) => ({ ...current, lostReasonLabel: event.target.value }))
              }
              className={inputClassName}
              placeholder="Why was this lead closed as lost?"
            />
          </Field>
        ) : null}

        <Field label="Notes / Remarks" required>
          <textarea
            rows={5}
            value={form.notes}
            onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
            className={inputClassName}
            placeholder="Document what happened, what was discussed, and what should happen next."
          />
        </Field>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="ds-button-secondary"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="ds-button-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Saving...' : 'Complete Follow-up'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}
