import { useQuery } from '@tanstack/react-query';

import { ApiError, type ApiClient } from '../api/client';
import type { Agent, Role, User } from '../api/types';
import { useAuth, useSession } from '../auth/auth-context';

async function loadAgents(api: ApiClient, role: Role, signal: AbortSignal): Promise<Agent[]> {
  if (role === 'admin') {
    const users = await api<User[]>('/users', { signal });
    return users.filter((user) => user.role === 'agent');
  }
  try {
    return await api<Agent[]>('/agents', { signal });
  } catch (error) {
    // Older versions of ticket_service let only admins see names. Agents then see id numbers.
    if (error instanceof ApiError && error.status === 404) return [];
    throw error;
  }
}

/** Everyone a ticket can be assigned to, and a name for any agent id. */
export function useAgents() {
  const { api } = useAuth();
  const { role, userId, username } = useSession();
  const { data: agents = [] } = useQuery({
    queryKey: ['agents'],
    queryFn: ({ signal }) => loadAgents(api, role, signal),
    staleTime: 5 * 60_000,
  });

  function agentName(id: number | null): string {
    if (id === null) return 'Unassigned';
    if (id === userId) return `${username} (you)`;
    return agents.find((agent) => agent.id === id)?.username ?? `Agent ${id}`;
  }

  return { agents, agentName };
}
