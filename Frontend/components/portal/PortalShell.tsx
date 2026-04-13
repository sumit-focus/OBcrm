'use client';

import type { ReactNode } from 'react';

type Branding = {
  companyName?: string;
  logo?: string;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  fontFamily?: string;
  loginHeading?: string;
  loginSubheading?: string;
};

type PortalShellProps = {
  branding?: Branding | null;
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  aside?: ReactNode;
};

export default function PortalShell({
  branding,
  eyebrow,
  title,
  description,
  children,
  aside = null,
}: PortalShellProps) {
  const primaryColor = branding?.primaryColor || '#18324f';
  const secondaryColor = branding?.secondaryColor || '#0f172a';
  const accentColor = branding?.accentColor || '#a88446';
  const companyName = branding?.companyName || 'Trust Education CRM';
  const brandInitial = companyName.charAt(0).toUpperCase() || 'T';

  return (
    <div
      className="min-h-screen px-4 py-10"
      style={{
        background: `radial-gradient(circle at top left, ${primaryColor}14 0%, transparent 26%), linear-gradient(180deg, #f8fafc 0%, #eef2f6 100%)`,
        fontFamily: branding?.fontFamily,
      }}
    >
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-7xl items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <section
          className="hidden rounded-[2rem] border border-slate-800/70 p-10 text-white shadow-[0_32px_96px_rgba(15,23,42,0.24)] lg:block"
          style={{
            background: `linear-gradient(180deg, ${secondaryColor} 0%, ${primaryColor} 100%)`,
          }}
        >
          <div className="inline-flex items-center gap-3 rounded-full border border-white/10 bg-white/[0.06] px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-slate-100/90">
            {branding?.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt={companyName || 'Tenant logo'}
                className="h-7 w-7 rounded-full bg-white/90 object-cover p-1"
                src={branding.logo}
              />
            ) : null}
            {companyName}
          </div>

          <h1 className="mt-8 max-w-xl text-4xl font-semibold tracking-[-0.045em]">{title}</h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-slate-100/85">{description}</p>

          {aside ? <div className="mt-10">{aside}</div> : null}

          <div className="mt-10 rounded-[1.6rem] border border-white/10 bg-white/[0.05] px-5 py-4 text-sm text-slate-200/85">
            Sessions remain scoped to the correct tenant context, with the existing backend
            authentication, RBAC, and workspace routing preserved.
          </div>
        </section>

        <section className="mx-auto w-full max-w-2xl rounded-[2rem] border border-slate-200/90 bg-white/95 p-8 shadow-[var(--ds-shadow-medium)] backdrop-blur sm:p-10">
          <div
            className="inline-flex items-center gap-3 rounded-full border px-3 py-2 text-xs font-semibold uppercase tracking-[0.22em]"
            style={{
              borderColor: `${primaryColor}24`,
              backgroundColor: `${primaryColor}10`,
              color: secondaryColor,
            }}
          >
            {branding?.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                alt={`${companyName} logo`}
                className="h-8 w-8 rounded-full border border-white/80 bg-white object-cover p-1 shadow-sm"
                src={branding.logo}
              />
            ) : (
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                {brandInitial}
              </span>
            )}
            {companyName}
          </div>

          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.24em]" style={{ color: primaryColor }}>
            {eyebrow}
          </p>
          <h2 className="mt-4 text-3xl font-semibold tracking-[-0.04em] text-slate-950">
            {branding?.loginHeading || title}
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            {branding?.loginSubheading || description}
          </p>
          <div className="mt-8">{children}</div>
        </section>
      </div>
    </div>
  );
}
