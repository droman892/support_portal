import { useState, type FormEvent } from 'react';

import { ApiError } from '../api/client';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { TextField } from '../ui/TextField';
import { useAuth, useSession } from './auth-context';
import { NewPasswordFields } from './NewPasswordFields';
import { checkNewPassword, type NewPasswordProblems } from './password-rules';
import { tooManyTries } from './too-many-tries';

export function ChangePasswordPage() {
  const { api, endAfterNewPassword } = useAuth();
  const { username } = useSession();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [currentProblem, setCurrentProblem] = useState<string>();
  const [problems, setProblems] = useState<NewPasswordProblems>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function change() {
    setPending(true);
    try {
      await api('/auth/change-password', {
        method: 'POST',
        body: { current_password: current, new_password: password },
      });
    } catch (cause) {
      setPending(false);
      if (!(cause instanceof ApiError)) setError('The password was not changed. Try again.');
      else if (cause.status === 400) setCurrentProblem('This is not your current password');
      else if (cause.status === 429) setError(tooManyTries(cause));
      else setError(cause.fields[0]?.message ?? cause.message);
      return;
    }
    endAfterNewPassword();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = checkNewPassword(password, repeat);
    setProblems(found);
    setCurrentProblem(current ? undefined : 'Enter your current password');
    setError(null);
    if (current && Object.keys(found).length === 0) void change();
  }

  return (
    <>
      <PageHeading title="Change password" />
      <form className="panel stack narrow" onSubmit={handleSubmit} noValidate>
        {/* Tells a password manager which saved login to update. */}
        <input type="text" autoComplete="username" value={username} readOnly hidden />
        <p>Changing it logs you out everywhere, including here.</p>
        {error && <Notice tone="error">{error}</Notice>}
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={current}
          error={currentProblem}
          onChange={(event) => setCurrent(event.target.value)}
        />
        <NewPasswordFields
          password={password}
          repeat={repeat}
          problems={problems}
          onPassword={setPassword}
          onRepeat={setRepeat}
        />
        <div className="button-row">
          <button className="button" disabled={pending}>
            Change password
          </button>
        </div>
      </form>
    </>
  );
}
