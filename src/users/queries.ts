import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError, type ApiClient } from '../api/client';
import type { Role, User } from '../api/types';
import { useAuth } from '../auth/auth-context';

export function useUsers() {
  const { api } = useAuth();
  return useQuery({
    queryKey: ['users'],
    queryFn: ({ signal }) => api<User[]>('/users', { signal }),
  });
}

export interface NewUser {
  username: string;
  email: string;
  role: Role;
  password: string;
}
export type UserChange = Partial<{
  email: string;
  role: Role;
  is_active: boolean;
  password: string;
}>;

function useUserMutation<Input>(send: (api: ApiClient, input: Input) => Promise<User>) {
  const { api } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => send(api, input),
    onSettled: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['users'] }),
        // The names and choices on the ticket screens come from the same accounts.
        client.invalidateQueries({ queryKey: ['agents'] }),
      ]),
  });
}

export const useCreateUser = () =>
  useUserMutation((api, body: NewUser) => api<User>('/users', { method: 'POST', body }));

export const useUpdateUser = (id: number) =>
  useUserMutation((api, body: UserChange) => api<User>(`/users/${id}`, { method: 'PATCH', body }));

export interface UserProblems {
  username?: string;
  email?: string;
  password?: string;
}

const FIELDS = ['username', 'email', 'password'] as const;
const TAKEN = { username: 'This username is taken', email: 'Another account uses this address' };

/** The API's messages, each for the box it is about. */
export function userProblems(error: unknown): UserProblems {
  if (!(error instanceof ApiError)) return {};
  const problems: UserProblems = {};
  for (const name of FIELDS) {
    const found = error.fields.find(({ field }) => field === name);
    if (!found) continue;
    const taken = error.status === 409 && name !== 'password';
    problems[name] = taken ? TAKEN[name] : found.message;
  }
  return problems;
}

export function userProblem(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Not saved. Try again.';
  const first = Object.values(userProblems(error)).find(Boolean) as string | undefined;
  return `Not saved. ${first ?? error.message}${/[.!?]$/.test(first ?? error.message) ? '' : '.'}`;
}
