import { Link, NavLink, Outlet } from 'react-router';

import { useAuth, useSession } from '../auth/auth-context';

export function Layout() {
  const { logout } = useAuth();
  const { username, role } = useSession();
  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="top-bar">
        <p className="brand">Support Portal</p>
        <nav aria-label="Main">
          <NavLink to="/tickets">Tickets</NavLink>
          <NavLink to="/summary">Summary</NavLink>
          {role === 'admin' && <NavLink to="/users">Users</NavLink>}
        </nav>
        <div className="account">
          <span>
            {username} <span className="quiet">({role})</span>
          </span>
          <Link to="/password">Password</Link>
          <button className="button button-quiet" onClick={logout}>
            Log out
          </button>
        </div>
      </header>
      <main id="content" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}
