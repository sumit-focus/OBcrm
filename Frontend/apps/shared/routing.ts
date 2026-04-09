import {
  getWorkspaceDestinationFromUser,
  getWorkspaceValueFromUser,
  isPlatformWorkspaceUser,
} from '@/services/authWorkspace';

export const isPlatformUser = (user: any): boolean =>
  isPlatformWorkspaceUser(user);

export const getTenantWorkspaceId = (user: any): string => {
  if (isPlatformUser(user)) {
    return '';
  }

  return String(user?.tenantId || user?.companyId || '').trim();
};

export const hasTenantWorkspaceContext = (user: any): boolean =>
  Boolean(getTenantWorkspaceId(user));

export const getDefaultWorkspacePath = (user: any): string =>
  getWorkspaceDestinationFromUser(user);

export const getWorkspaceLabel = (user: any): string =>
  getWorkspaceValueFromUser(user) === 'platform'
    ? 'Platform Workspace'
    : 'Tenant Workspace';
