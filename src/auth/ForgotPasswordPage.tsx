import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { ApiError } from '../api/client';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { TextField } from '../ui/TextField';
import { useAuth } from './auth-context';
import { tooManyTries } from './too-many-tries';

export function ForgotPasswordPage() {
  const { api } = useAuth();
  const [email, setEmail] = useState('');
  const [problem, setProblem] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<'asking' | 'sending' | 'sent'>('asking');

  async function requestCode() {
    setState('sending');
    try {
      await api('/auth/password-reset/request', { method: 'POST', body: { email: email.trim() } });
      setState('sent');
    } catch (cause) {
      setState('asking');
      if (!(cause instanceof ApiError)) setError('The code was not requested. Try again.');
      else if (cause.status === 422) setProblem('Enter a full email address');
      else if (cause.status === 429) setError(tooManyTries(cause));
      else setError(cause.message);
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setProblem(email.trim() ? undefined : 'Enter your email address');
    if (email.trim()) void requestCode();
  }

  return (
    <main className="login">
      <p className="brand">Support Portal</p>
      <PageHeading title="Reset your password" />
      {error && <Notice tone="error">{error}</Notice>}
      {state === 'sent' ? (
        <div className="stack">
          {/* The API never says whether the address has an account, so neither does this. */}
          <Notice tone="info">
            If an account uses that address, a code is on its way. It works once, for 30 minutes.
          </Notice>
          <Link className="button" to="/reset-password">
            Enter the code
          </Link>
        </div>
      ) : (
        <form className="stack" onSubmit={handleSubmit} noValidate>
          <TextField
            label="Email address"
            hint="A reset code is sent to it"
            type="email"
            autoComplete="email"
            value={email}
            error={problem}
            onChange={(event) => setEmail(event.target.value)}
          />
          <button className="button" disabled={state === 'sending'}>
            Send code
          </button>
        </form>
      )}
      <p className="after-form">
        {state !== 'sent' && (
          <>
            <Link to="/reset-password">I have a code</Link>
            <br />
          </>
        )}
        <Link to="/login">Back to login</Link>
      </p>
    </main>
  );
}
