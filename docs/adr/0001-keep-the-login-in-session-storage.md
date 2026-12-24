# ADR 0001: Keep the login in session storage

**Status:** Accepted

## Context

ticket_service returns a bearer token that lasts 60 minutes and cannot be renewed. The browser has to keep it somewhere between requests.

## Options considered

- **Memory only.** The safest choice, but a page refresh or a bookmarked link opened in the same tab logs the user out.
- **Local storage.** Survives everything, including closing the browser, so a token stays behind on a shared computer.
- **Session storage.** Survives a refresh and is dropped when the tab closes. Any script running on the page could read it.
- **A cookie that scripts cannot read.** Protects the token from scripts, but ticket_service does not issue cookies, and it would then need protection against forged requests from other sites.

## Decision

Use session storage, and reduce the risk that a hostile script ever runs:

- The built page has a content security policy that allows only this app's own scripts, and lets the page contact only itself and the API (`config/content-security-policy.ts`).
- React escapes everything it shows, and the app never inserts raw HTML.
- The build refuses an API address that is not https, except on the developer's own computer.

## Consequences

- A user who refreshes stays logged in. A new tab asks for a new login.
- If a hostile script did run, it could use the token until it expires, at most 60 minutes after login.
- Logging out forgets the token in this tab. ticket_service has no endpoint that cancels a token early, other than a password change.
