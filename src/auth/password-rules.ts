export interface NewPasswordProblems {
  password?: string;
  repeat?: string;
}

/** The API's own limits. The upper one is in bytes, because accented letters take more than one. */
export function checkNewPassword(password: string, repeat: string): NewPasswordProblems {
  const problems: NewPasswordProblems = {};
  if ([...password].length < 8) problems.password = 'Use at least 8 characters';
  else if (new TextEncoder().encode(password).length > 72) problems.password = 'Use a shorter one';
  if (password !== repeat) problems.repeat = 'The two passwords are different';
  return problems;
}
