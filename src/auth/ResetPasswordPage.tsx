import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';

import { ApiError } from '../api/client';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { TextField } from '../ui/TextField';
import { useAuth } from './auth-context';
import { NewPasswordFields } from './NewPasswordFields';
import { checkNewPassword, type NewPasswordProblems } from './password-rules';
import { tooManyTries } from './too-many-tries';

export function ResetPasswordPage() {
  const { api, endAfterNewPassword } = useAuth();
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [codeProblem, setCodeProblem] = useState<string>();
  const [problems, setProblems] = useState<NewPasswordProblems>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function reset() {
    setPending(true);
    try {
      await api('/auth/password-reset/confirm', {
        method: 'POST',
        body: { code: code.trim(), new_password: password },
      });
    } catch (cause) {
      setPending(false);
      if (!(cause instanceof ApiError)) setError('The password was not changed. Try again.');
      else if (cause.status === 400) {
        setCodeProblem('This code is wrong, used or expired. Request a new one.');
      } else if (cause.status === 429) setError(tooManyTries(cause));
      else setError(cause.fields[0]?.message ?? cause.message);
      return;
    }
    endAfterNewPassword();
    void navigate('/login');
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = checkNewPassword(password, repeat);
    setProblems(found);
    setCodeProblem(code.trim() ? undefined : 'Enter the code from the email');
    setError(null);
    if (code.trim() && Object.keys(found).length === 0) void reset();
  }

  return (
    <main className="login">
      <p className="brand">Support Portal</p>
      <PageHeading title="Choose a new password" />
      {error && <Notice tone="error">{error}</Notice>}
      <form className="stack" onSubmit={handleSubmit} noValidate>
        <TextField
          label="Code from the email"
          autoComplete="one-time-code"
          spellCheck={false}
          value={code}
          error={codeProblem}
          onChange={(event) => setCode(event.target.value)}
        />
        <NewPasswordFields
          password={password}
          repeat={repeat}
          problems={problems}
          onPassword={setPassword}
          onRepeat={setRepeat}
        />
        <button className="button" disabled={pending}>
          Change password
        </button>
      </form>
      <p className="after-form">
        <Link to="/forgot-password">Request a new code</Link>
        <br />
        <Link to="/login">Back to login</Link>
      </p>
    </main>
  );
}
