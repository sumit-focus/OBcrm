export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'MANAGER' | 'STAFF' | 'COUNSELOR' | string;

export interface User {
  id?: string;
  _id?: string;
  name: string;
  email: string;
  role: Role;
  tenantId?: string;
}
