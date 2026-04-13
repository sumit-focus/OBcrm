'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Mail, MapPin, NotebookPen, Phone, UserRound } from 'lucide-react';
import { StatusPill } from '@/components/app/shared';
import { addProfileNote } from '@/lib/api/profile';

interface ProfileHeaderProps {
  profile: any;
  type: 'lead' | 'student';
  clientId: string;
}

const ProfileHeader: React.FC<ProfileHeaderProps> = ({ profile, type, clientId }) => {
  const [quickNote, setQuickNote] = useState('');
  const [saving, setSaving] = useState(false);

  const resolvedLocation =
    profile?.address?.country ||
    profile?.preferredLocation ||
    profile?.branchId?.name ||
    profile?.branchName ||
    'Location unknown';
  const resolvedOwner =
    profile?.assignedCounselor?.name ||
    profile?.assignedCounsellor?.name ||
    profile?.primaryAssigneeId?.name ||
    profile?.assignedTo?.name ||
    'Unassigned';
  const resolvedStatus = profile?.status || (type === 'student' ? 'prospect' : 'new');
  const resolvedSource = profile?.source || (type === 'student' ? 'lead conversion' : 'manual');
  const fullName =
    profile?.fullName ||
    `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() ||
    'Unnamed profile';

  const getInitials = (name: string) => {
    if (!name) return 'UN';
    const parts = name.split(' ').filter(Boolean);
    if (parts.length > 1) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return parts[0].substring(0, 2).toUpperCase();
  };

  const handleQuickNote = async () => {
    if (!quickNote.trim()) return;

    try {
      setSaving(true);
      await addProfileNote(clientId, type, quickNote.trim(), true);
      setQuickNote('');
    } catch (err) {
      console.error('Quick note failed', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="brand-grid-surface p-6 md:p-8">
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex min-w-0 items-start gap-5">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[1.75rem] bg-slate-950 text-2xl font-semibold text-white shadow-lg">
            {getInitials(fullName)}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap gap-2">
              <StatusPill tone={type === 'student' ? 'converted' : 'pending'}>{type}</StatusPill>
              <StatusPill tone={String(resolvedStatus).toLowerCase()}>
                {String(resolvedStatus).replace(/_/g, ' ')}
              </StatusPill>
            </div>

            <h1 className="mt-4 text-[clamp(2rem,1.5rem+0.9vw,2.8rem)] font-semibold tracking-[-0.05em] text-slate-950">
              {fullName}
            </h1>

            <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-600">
              <span className="inline-flex items-center gap-2">
                <Mail className="h-4 w-4 text-slate-400" />
                {profile?.email || 'No email provided'}
              </span>
              <span className="inline-flex items-center gap-2">
                <Phone className="h-4 w-4 text-slate-400" />
                {profile?.phone || profile?.mobile || 'No phone provided'}
              </span>
              <span className="inline-flex items-center gap-2">
                <MapPin className="h-4 w-4 text-slate-400" />
                {resolvedLocation}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <span className="ds-chip">Owner: {resolvedOwner}</span>
              <span className="ds-chip">Source: {resolvedSource}</span>
            </div>
          </div>
        </div>

        <div className="grid w-full gap-3 xl:max-w-[360px]">
          <div className="rounded-[1.5rem] border border-slate-200 bg-white/90 p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <NotebookPen className="h-4 w-4 text-slate-500" />
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
                Quick note
              </p>
            </div>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                placeholder="Capture the latest context..."
                value={quickNote}
                onChange={(event) => setQuickNote(event.target.value)}
                className="ds-field w-full"
              />
              <button
                onClick={handleQuickNote}
                disabled={saving || !quickNote.trim()}
                type="button"
                className="ds-button-primary"
              >
                {saving ? 'Saving' : 'Add'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href={type === 'student' ? '/tenant/applications' : `/tenant/leads/${clientId}`}
              className="ds-button-secondary"
            >
              {type === 'student' ? 'Applications' : 'Lead workspace'}
            </Link>
            <Link href="/tenant/follow-ups" className="ds-button-primary">
              Follow-up
              <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <div className="rounded-[1.35rem] border border-slate-200 bg-white/85 px-4 py-4">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
            Status
          </p>
          <p className="mt-2 text-base font-semibold text-slate-950">
            {String(resolvedStatus).replace(/_/g, ' ')}
          </p>
        </div>
        <div className="rounded-[1.35rem] border border-slate-200 bg-white/85 px-4 py-4">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
            Owner
          </p>
          <p className="mt-2 text-base font-semibold text-slate-950">{resolvedOwner}</p>
        </div>
        <div className="rounded-[1.35rem] border border-slate-200 bg-white/85 px-4 py-4">
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.2em] text-slate-500">
            Contact
          </p>
          <p className="mt-2 flex items-center gap-2 text-base font-semibold text-slate-950">
            <UserRound className="h-4 w-4 text-slate-400" />
            {profile?.phone || profile?.mobile || 'Not provided'}
          </p>
        </div>
      </div>
    </section>
  );
};

export default ProfileHeader;
