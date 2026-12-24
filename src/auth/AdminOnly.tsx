import { Outlet } from 'react-router';

import { PageHeading } from '../ui/PageHeading';
import { useSession } from './auth-context';

/** Explains the page instead of loading it. The API refuses these calls from an agent anyway. */
export function AdminOnly() {
  if (useSession().role === 'admin') return <Outlet />;
  return (
    <>
      <PageHeading title="For admins only" />
      <p>Your account cannot open this page. Ask an admin if you need something changed here.</p>
    </>
  );
}
