import { Link } from 'react-router';

import { PageHeading } from './PageHeading';

export function NotFoundPage() {
  return (
    <>
      <PageHeading title="Page not found" />
      <p>
        Nothing is at this address. <Link to="/">Go to the ticket list</Link>.
      </p>
    </>
  );
}
