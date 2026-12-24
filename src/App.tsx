import { Navigate, Route, Routes } from 'react-router';

import { AuthProvider } from './auth/AuthProvider';
import { LoginPage } from './auth/LoginPage';
import { RequireLogin } from './auth/RequireLogin';
import { NewTicketPage } from './tickets/NewTicketPage';
import { SummaryPage } from './tickets/SummaryPage';
import { TicketListPage } from './tickets/TicketListPage';
import { TicketPage } from './tickets/TicketPage';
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
            <Route path="tickets/new" element={<NewTicketPage />} />
            <Route path="tickets/:id" element={<TicketPage />} />
            <Route path="summary" element={<SummaryPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}
