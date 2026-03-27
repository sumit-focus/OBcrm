import { redirect } from 'next/navigation';

export default function ApplicationsLookupRedirect() {
  redirect('/tenant/applications/lookup');
}
