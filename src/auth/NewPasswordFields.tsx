import { TextField } from '../ui/TextField';
import type { NewPasswordProblems } from './password-rules';

interface Props {
  password: string;
  repeat: string;
  problems: NewPasswordProblems;
  onPassword: (value: string) => void;
  onRepeat: (value: string) => void;
}

export function NewPasswordFields({ password, repeat, problems, onPassword, onRepeat }: Props) {
  return (
    <>
      <TextField
        label="New password"
        hint="At least 8 characters"
        type="password"
        autoComplete="new-password"
        value={password}
        error={problems.password}
        onChange={(event) => onPassword(event.target.value)}
      />
      <TextField
        label="New password again"
        type="password"
        autoComplete="new-password"
        value={repeat}
        error={problems.repeat}
        onChange={(event) => onRepeat(event.target.value)}
      />
    </>
  );
}
