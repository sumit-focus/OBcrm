'use client';

const STORAGE_KEYS = {
  student: 'trust-education:portal:student-token',
  agent: 'trust-education:portal:agent-token',
} as const;

export const getPortalToken = (portalType: 'student' | 'agent') => {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(STORAGE_KEYS[portalType]) || '';
};

export const setPortalToken = (portalType: 'student' | 'agent', token: string) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEYS[portalType], token);
};

export const clearPortalToken = (portalType: 'student' | 'agent') => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEYS[portalType]);
};
