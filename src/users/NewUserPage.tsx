import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';

import type { Role } from '../api/types';
import { NewPasswordFields } from '../auth/NewPasswordFields';
import { checkNewPassword, type NewPasswordProblems } from '../auth/password-rules';
import { Notice } from '../ui/Notice';
import { PageHeading } from '../ui/PageHeading';
import { SelectField } from '../ui/SelectField';
import { TextField } from '../ui/TextField';
import { roleOptions } from './roles';
import { useCreateUser, userProblem, userProblems, type UserProblems } from './queries';

export function NewUserPage() {
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('agent');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [problems, setProblems] = useState<UserProblems & NewPasswordProblems>({});
  const create = useCreateUser();
  const navigate = useNavigate();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found: UserProblems & NewPasswordProblems = checkNewPassword(password, repeat);
    if (!username.trim()) found.username = 'Enter a username';
    if (!email.trim()) found.email = 'Enter an email address';
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    create.mutate(
      { username: username.trim(), email: email.trim(), role, password },
      {
        onSuccess: ({ id }) => void navigate(`/users/${id}`, { state: { created: true } }),
        onError: (error) => setProblems(userProblems(error)),
      },
    );
  }

  return (
    <>
      <PageHeading title="Create user" />
      <form className="panel stack narrow" onSubmit={handleSubmit} noValidate>
        {create.error && <Notice tone="error">{userProblem(create.error)}</Notice>}
        <TextField
          label="Username"
          hint="It cannot be changed later"
          autoComplete="off"
          maxLength={50}
          value={username}
          error={problems.username}
          onChange={(event) => setUsername(event.target.value)}
        />
        <TextField
          label="Email address"
          hint="Used only for password reset codes"
          type="email"
          autoComplete="off"
          value={email}
          error={problems.email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <SelectField
          label="Role"
          hint="An admin can manage users and change every ticket"
          options={roleOptions}
          value={role}
          onChange={(event) => setRole(event.target.value as Role)}
        />
        <NewPasswordFields
          password={password}
          repeat={repeat}
          problems={problems}
          onPassword={setPassword}
          onRepeat={setRepeat}
        />
        <div className="button-row">
          <button className="button" disabled={create.isPending}>
            Create user
          </button>
          <Link to="/users" className="button button-quiet">
            Cancel
          </Link>
        </div>
      </form>
    </>
  );
}
