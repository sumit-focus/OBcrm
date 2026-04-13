'use client';

import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

type ActionDrawerProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  widthClassName?: string;
};

export default function ActionDrawer({
  open,
  onClose,
  title,
  description = '',
  children,
  widthClassName = 'w-full max-w-xl',
}: ActionDrawerProps) {
  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[120]">
      <button
        aria-label="Dismiss drawer overlay"
        className="absolute inset-0 bg-slate-950/35 backdrop-blur-[3px]"
        onClick={onClose}
        type="button"
      />
      <aside
        aria-modal="true"
        className={`absolute inset-y-0 right-0 ${widthClassName} overflow-y-auto border-l border-slate-200 bg-[linear-gradient(180deg,#f8fafc_0%,#f4f6f8_100%)] shadow-[0_28px_96px_rgba(15,23,42,0.2)]`}
        role="dialog"
      >
        <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/92 px-6 py-5 backdrop-blur relative">
          <div className="absolute inset-x-0 top-0 h-1 bg-slate-950" />
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-500">
                Action Drawer
              </p>
              <h2 className="mt-2 text-[1.75rem] font-semibold tracking-[-0.04em] text-slate-950">
                {title}
              </h2>
              {description ? (
                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">{description}</p>
              ) : null}
            </div>
            <button
              aria-label="Close drawer"
              className="rounded-2xl border border-slate-200 bg-white p-2 text-slate-500 transition hover:bg-slate-50 hover:text-slate-900"
              onClick={onClose}
              type="button"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
        <div className="px-6 py-6">{children}</div>
      </aside>
    </div>
  );
}
