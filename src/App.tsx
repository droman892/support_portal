import { Navigate, Route, Routes } from 'react-router';

import { AuthProvider } from './auth/AuthProvider';
import { LoginPage } from './auth/LoginPage';
import { RequireLogin } from './auth/RequireLogin';
import { TicketListPage } from './tickets/TicketListPage';
import { Layout } from './ui/Layout';
import { NotFoundPage } from './ui/NotFoundPage';

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<RequireLogin />}>
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/tickets" replace />} />
            <Route path="tickets" element={<TicketListPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
