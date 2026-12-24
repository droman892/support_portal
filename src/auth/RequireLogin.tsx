import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import { createQueryClient } from '../api/query-client';
import { useAuth } from './auth-context';

export function RequireLogin() {
  const { session, ended } = useAuth();
  const location = useLocation();

  if (!session) {
    // The user returns to this page after logging in, unless they left on purpose.
    const from = ended === 'logout' || ended === 'new-password' ? undefined : location;
    return <Navigate to="/login" replace state={{ from }} />;
  }
  // The key gives each login its own cache, so one user never sees data loaded for another.
  return <LoggedIn key={session.token} />;
}

function LoggedIn() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
    </QueryClientProvider>
  );
}
