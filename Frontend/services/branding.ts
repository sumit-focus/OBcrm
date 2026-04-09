import { publicAPI } from '@/services/api';

export const DEFAULT_BRANDING = {
  companyName: 'Trust Education CRM',
  logo: '',
  favicon: '',
  primaryColor: '#113a63',
  secondaryColor: '#0f172a',
  accentColor: '#c49b2a',
  fontFamily: 'var(--font-sans)',
  loginHeading: 'Enter your operating workspace',
  loginSubheading:
    'Run counselling, admissions, documents, finance, and branch execution from one premium tenant-safe system.',
  theme: 'light',
  supportEmail: '',
};

export const normalizeBranding = (value = {}) => ({
  ...DEFAULT_BRANDING,
  ...value,
});

const hexToRgbChannels = (value = '', fallback = '17 58 99') => {
  const normalized = String(value || '').trim().replace('#', '');

  if (!normalized) {
    return fallback;
  }

  const safeHex =
    normalized.length === 3
      ? normalized
          .split('')
          .map((character) => `${character}${character}`)
          .join('')
      : normalized;

  if (!/^[0-9a-f]{6}$/i.test(safeHex)) {
    return fallback;
  }

  const red = parseInt(safeHex.slice(0, 2), 16);
  const green = parseInt(safeHex.slice(2, 4), 16);
  const blue = parseInt(safeHex.slice(4, 6), 16);

  return `${red} ${green} ${blue}`;
};

export const applyBrandingToDocument = (branding: any) => {
  if (typeof document === 'undefined') {
    return;
  }

  const nextBranding = normalizeBranding(branding);
  const root = document.documentElement;
  root.style.setProperty('--brand-primary', nextBranding.primaryColor);
  root.style.setProperty('--brand-secondary', nextBranding.secondaryColor);
  root.style.setProperty('--brand-accent', nextBranding.accentColor);
  root.style.setProperty('--brand-font-family', nextBranding.fontFamily || DEFAULT_BRANDING.fontFamily);
  root.style.setProperty(
    '--brand-primary-rgb',
    hexToRgbChannels(nextBranding.primaryColor, '17 58 99')
  );
  root.style.setProperty(
    '--brand-secondary-rgb',
    hexToRgbChannels(nextBranding.secondaryColor, '15 23 42')
  );
  root.style.setProperty(
    '--brand-accent-rgb',
    hexToRgbChannels(nextBranding.accentColor, '196 155 42')
  );
};

export const getPublicBranding = async (slug: string) => {
  return publicAPI.getForm(slug);
};
