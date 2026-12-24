import { useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router';

import type { Role, User } from '../api/types';
import { useSession } from '../auth/auth-context';
import { NewPasswordFields } from '../auth/NewPasswordFields';
import { checkNewPassword, type NewPasswordProblems } from '../auth/password-rules';
import { LoadProblem } from '../ui/LoadProblem';
import { ResultNotice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { reportChange, type Result } from '../ui/report-change';
import { SelectField } from '../ui/SelectField';
import { TextField } from '../ui/TextField';
import { useUpdateUser, userProblem, useUsers, type UserChange } from './queries';
import { roleOptions } from './roles';

export function UserPage() {
  const { id } = useParams();
  // ticket_service has no call for one user, and the whole list is short.
  const { data: users, error, refetch } = useUsers();
  const user = users?.find((item) => String(item.id) === id);

  if (user) return <UserView key={user.id} user={user} />;
  if (users) {
    return (
      <>
        <PageHeading title="User not found" />
        <p>
          No user is at this address. <Link to="/users">Go to the user list</Link>.
        </p>
      </>
    );
  }
  return (
    <>
      <PageHeading title="User" />
      {error ? (
        <LoadProblem what="The user" error={error} onRetry={() => void refetch()} />
      ) : (
        <p role="status">Loading the user</p>
      )}
    </>
  );
}

interface SectionProps {
  user: User;
  onResult: (result: Result) => void;
}

function UserView({ user }: { user: User }) {
  const { userId } = useSession();
  const created = (useLocation().state as { created?: boolean } | null)?.created;
  const [result, setResult] = useState<(Result & { key: number }) | null>(
    created ? { tone: 'success', text: 'User created. They can log in now.', key: 0 } : null,
  );
  const report = (next: Result) => setResult((last) => ({ ...next, key: (last?.key ?? 0) + 1 }));
  const isSelf = user.id === userId;

  return (
    <>
      <PageHeading title={user.username} />
      {result && (
        <ResultNotice key={result.key} tone={result.tone}>
          {result.text}
        </ResultNotice>
      )}
      <div className="ticket-columns">
        <DetailsForm user={user} isSelf={isSelf} onResult={report} />
        {isSelf ? (
          <section className="panel stack" aria-labelledby="self-heading">
            <h2 id="self-heading">This is your account</h2>
            <p>
              Another admin has to change your role or access, so you cannot lock yourself out. You
              can <Link to="/password">change your password</Link> yourself.
            </p>
          </section>
        ) : (
          <div className="stack">
            <AccessForm user={user} onResult={report} />
            <PasswordForm user={user} onResult={report} />
          </div>
        )}
      </div>
    </>
  );
}

function DetailsForm({ user, isSelf, onResult }: SectionProps & { isSelf: boolean }) {
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState(user.role);
  const update = useUpdateUser(user.id);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const change: UserChange = {};
    if (email.trim() !== user.email) change.email = email.trim();
    if (role !== user.role) change.role = role;
    if (Object.keys(change).length === 0) {
      onResult({ tone: 'success', text: 'Nothing to save.' });
      return;
    }
    void reportChange(update.mutateAsync(change), 'Details saved.', userProblem, onResult);
  }

  return (
    <section className="panel" aria-labelledby="details-heading">
      <form className="stack" onSubmit={handleSubmit} noValidate>
        <h2 id="details-heading">Details</h2>
        <TextField
          label="Email address"
          hint="Used only for password reset codes"
          type="email"
          autoComplete="off"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {!isSelf && (
          <SelectField
            label="Role"
            options={roleOptions}
            value={role}
            onChange={(event) => setRole(event.target.value as Role)}
          />
        )}
        <div className="button-row">
          <button className="button" disabled={update.isPending}>
            Save details
          </button>
        </div>
      </form>
    </section>
  );
}

function AccessForm({ user, onResult }: SectionProps) {
  const [confirming, setConfirming] = useState(false);
  const update = useUpdateUser(user.id);

  function setActive(active: boolean) {
    setConfirming(false);
    void reportChange(
      update.mutateAsync({ is_active: active }),
      active ? 'User reactivated. They can log in again.' : 'User deactivated and logged out.',
      userProblem,
      onResult,
    );
  }

  return (
    <section className="panel stack" aria-labelledby="access-heading">
      <h2 id="access-heading">Access</h2>
      {!user.is_active ? (
        <>
          <p>This account is deactivated, so nobody can log in with it.</p>
          <div className="button-row">
            <button
              className="button button-quiet"
              disabled={update.isPending}
              onClick={() => setActive(true)}
            >
              Reactivate
            </button>
          </div>
        </>
      ) : confirming ? (
        <>
          <p>
            {user.username} is logged out at once. Their tickets stay assigned to them until an
            admin reassigns them.
          </p>
          <div className="button-row">
            {/* The button that asked is gone, so the focus moves here. */}
            <button className="button" autoFocus onClick={() => setActive(false)}>
              Deactivate {user.username}
            </button>
            <button className="button button-quiet" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          <p>This account is active.</p>
          <div className="button-row">
            <button
              className="button button-quiet"
              disabled={update.isPending}
              onClick={() => setConfirming(true)}
            >
              Deactivate
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function PasswordForm({ user, onResult }: SectionProps) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [problems, setProblems] = useState<NewPasswordProblems>({});
  const update = useUpdateUser(user.id);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = checkNewPassword(password, repeat);
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    setPassword('');
    setRepeat('');
    void reportChange(
      update.mutateAsync({ password }),
      `Password set. ${user.username} is logged out everywhere.`,
      userProblem,
      onResult,
    );
  }

  return (
    <section className="panel" aria-labelledby="password-heading">
      <form className="stack" onSubmit={handleSubmit} noValidate>
        <h2 id="password-heading">Set a new password</h2>
        <NewPasswordFields
          password={password}
          repeat={repeat}
          problems={problems}
          onPassword={setPassword}
          onRepeat={setRepeat}
        />
        <div className="button-row">
          <button className="button button-quiet" disabled={update.isPending}>
            Set password
          </button>
        </div>
      </form>
    </section>
  );
}
