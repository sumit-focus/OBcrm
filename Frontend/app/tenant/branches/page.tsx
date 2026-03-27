import { redirect } from 'next/navigation';

export default function TenantBranchesRoute() {
  redirect('/tenant/settings?panel=branches');
}
