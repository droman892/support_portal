import { useSession } from './auth/auth-context';
import { PageHeading } from './ui/PageHeading';

export function HomePage() {
  const { username } = useSession();
  return (
    <>
      <PageHeading title="Home" />
      <p>You are logged in as {username}. The ticket screens are not built yet.</p>
    </>
  );
}
