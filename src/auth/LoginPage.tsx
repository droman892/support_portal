import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, type Location } from 'react-router';

import { ApiError } from '../api/client';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { TextField } from '../ui/TextField';
import { useAuth } from './auth-context';
import { tooManyTries } from './too-many-tries';

export function LoginPage() {
  const { session, ended, login } = useAuth();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (session) {
    const from = (location.state as { from?: Location } | null)?.from;
    return <Navigate to={from ? { pathname: from.pathname, search: from.search } : '/'} replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (cause) {
      setError(loginProblem(cause));
      setPending(false);
    }
  }

  return (
    <main className="login">
      <p className="brand">Support Portal</p>
      <PageHeading title="Log in" />
      {ended === 'expired' && !error && (
        <Notice tone="info">Your session ended. Log in again to carry on where you were.</Notice>
      )}
      {ended === 'new-password' && !error && (
        <Notice tone="success">Password changed. Log in with the new one.</Notice>
      )}
      {error && <Notice tone="error">{error}</Notice>}
      <form onSubmit={(event) => void handleSubmit(event)} className="stack">
        <TextField
          label="Username"
          name="username"
          autoComplete="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          required
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <button className="button" disabled={pending}>
          {pending ? 'Logging in' : 'Log in'}
        </button>
      </form>
      <p className="after-form">
        <Link to="/forgot-password">Forgot your password?</Link>
      </p>
    </main>
  );
}

function loginProblem(cause: unknown): string {
  if (!(cause instanceof ApiError)) return 'Login failed. Try again.';
  if (cause.status === 429) return tooManyTries(cause);
  // The API uses one message for a wrong username and a wrong password, so this cannot reveal
  // which accounts exist.
  if (cause.status === 401) return 'The username or password is wrong.';
  return cause.message;
}
