import { redirect } from 'next/navigation';

export default function TenantUsersRoute() {
  redirect('/tenant/settings?panel=users');
}
