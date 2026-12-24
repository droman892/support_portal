import { Navigate, Route, Routes } from 'react-router';

import { AdminOnly } from './auth/AdminOnly';
import { AuthProvider } from './auth/AuthProvider';
import { ChangePasswordPage } from './auth/ChangePasswordPage';
import { ForgotPasswordPage } from './auth/ForgotPasswordPage';
import { LoginPage } from './auth/LoginPage';
import { RequireLogin } from './auth/RequireLogin';
import { ResetPasswordPage } from './auth/ResetPasswordPage';
import { ImportPage } from './tickets/ImportPage';
import { NewTicketPage } from './tickets/NewTicketPage';
import { SummaryPage } from './tickets/SummaryPage';
import { TicketListPage } from './tickets/TicketListPage';
import { TicketPage } from './tickets/TicketPage';
import { Layout } from './ui/Layout';
import { NotFoundPage } from './ui/NotFoundPage';
import { NewUserPage } from './users/NewUserPage';
import { UserListPage } from './users/UserListPage';
import { UserPage } from './users/UserPage';

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route element={<RequireLogin />}>
          <Route element={<Layout />}>
            <Route index element={<Navigate to="/tickets" replace />} />
            <Route path="tickets" element={<TicketListPage />} />
            <Route path="tickets/new" element={<NewTicketPage />} />
            <Route path="tickets/:id" element={<TicketPage />} />
            <Route path="summary" element={<SummaryPage />} />
            <Route path="password" element={<ChangePasswordPage />} />
            <Route element={<AdminOnly />}>
              <Route path="tickets/import" element={<ImportPage />} />
              <Route path="users" element={<UserListPage />} />
              <Route path="users/new" element={<NewUserPage />} />
              <Route path="users/:id" element={<UserPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
