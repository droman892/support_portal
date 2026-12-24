import { Link } from 'react-router';

import { LoadProblem } from '../ui/LoadProblem';
import { PageHeading } from '../ui/PageHeading';
import { useUsers } from './queries';

export function UserListPage() {
  const { data: users, error, refetch } = useUsers();
  return (
    <>
      <PageHeading title="Users">
        <Link to="/users/new" className="button">
          Create user
        </Link>
      </PageHeading>
      {users ? (
        <div className="table-scroll" role="region" aria-label="Users" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Username</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Access</th>
              </tr>
            </thead>
            <tbody>
              {[...users]
                .sort((a, b) => a.username.localeCompare(b.username))
                .map((user) => (
                  <tr key={user.id} className={user.is_active ? undefined : 'quiet'}>
                    <th scope="row">
                      <Link to={`/users/${user.id}`}>{user.username}</Link>
                    </th>
                    <td>{user.email}</td>
                    <td>{user.role === 'admin' ? 'Admin' : 'Agent'}</td>
                    <td>{user.is_active ? 'Active' : 'Deactivated'}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : error ? (
        <LoadProblem what="The users" error={error} onRetry={() => void refetch()} />
      ) : (
        <p role="status">Loading users</p>
      )}
    </>
  );
}
