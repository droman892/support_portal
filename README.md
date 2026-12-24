# support_portal

The web app for a support ticket system, built with React and TypeScript. Staff use it to find tickets, work on them and close them. It talks to [ticket_service](https://github.com/droman892/ticket_service), which owns all ticket data and rules, only through its API.

![The ticket list, with filters above a table of tickets](docs/images/ticket-list.png)

**Status:** the staff side works. A customer portal, comments and work notes wait for customer accounts and message storage in ticket_service. The app is not hosted yet.

## What staff can do

- **Log in** and return to the page they asked for. A login lasts 60 minutes.
- **Find tickets** by status, priority, agent, customer or number, and sort them. Filters are part of the address, so a view can be bookmarked and shared.
- **Work on a ticket:** edit its details, move it through its lifecycle, and record whether the customer accepts the fix. Admins also assign tickets.
- **Create tickets.** A number that already exists links to its ticket.
- **Change a password,** or reset a forgotten one with a code sent by email.
- **Import tickets from a CSV file,** as an admin, with a reason for every row that was skipped.
- **Manage users,** as an admin: create accounts, change roles, set passwords, and deactivate or reactivate people.
- **See counts** by status, priority and customer, each linked to its tickets.

Screens offer only what the ticket's status and the user's role allow. ticket_service checks every change again.

![A ticket page, with its progress, details and next steps](docs/images/ticket-page.png)

## Run it

You need Node 22 or later and a running ticket_service. Its [README](https://github.com/droman892/ticket_service#readme) explains how to start one and create the first admin.

```bash
npm ci
npm run dev
```

Open the address it prints and log in with a ticket_service account. The dev server passes API calls on to `http://127.0.0.1:8000`. To change that, copy `.env.example` to `.env`.

**Hosting it.** `npm run build` writes plain files to `dist`, which any static host can serve. Two settings matter:

- Build with `VITE_API_BASE_URL` set to the full https address of ticket_service, and allow this app's address in ticket_service.
- Serve `index.html` for every unknown path, because the app handles its own addresses.

## How it is built

| Part         | Choice                  | Why                                                                  |
| ------------ | ----------------------- | -------------------------------------------------------------------- |
| Screens      | React, TypeScript, Vite | Types catch mismatches with the API while writing                    |
| Loading data | TanStack Query          | Handles loading, retries and refreshing after a change               |
| Addresses    | React Router            | Every view has its own address                                       |
| Styling      | One plain CSS file      | A handful of screens does not need a framework                       |
| Typeface     | Atkinson Hyperlegible   | Keeps look-alike characters apart, such as 0 and O in ticket numbers |

- `src/api` calls ticket_service and turns every failure into one error type.
- `src/auth` handles login and the session.
- `src/tickets` holds the ticket screens. Its lifecycle and permission rules are in one file, `src/tickets/rules.ts`.
- `src/ui` holds the shared pieces, such as fields and notices.

Decisions, with the options that were rejected:

- [Keep the login in session storage](docs/adr/0001-keep-the-login-in-session-storage.md)
- [Offer only what the API allows, and let the API decide](docs/adr/0002-offer-only-what-the-api-allows.md)

## Security

- The login token is kept in the tab's session storage and dropped when the tab closes.
- The built page has a content security policy. Only its own scripts run, and it can contact only itself and ticket_service.
- Each login gets its own data cache, so one user never sees what was loaded for another.
- The code holds no secrets, because anyone can read it in the browser.

## Checks

| Task                                             | Command                              |
| ------------------------------------------------ | ------------------------------------ |
| Format, lint, types and tests                    | `npm run check`                      |
| Accessibility and phone layout, on the built app | `npm run build && npm run test:a11y` |
| Main paths against a real ticket_service         | `npm run build && npm run test:live` |

The browser tests need a browser the first time: `npx playwright install chromium`. The live tests also need the admin account named in `.env.example`, set as environment variables. They create users and tickets, so use a throwaway service.

GitHub runs all of these on every push, with ticket_service and PostgreSQL started for the live tests. It also runs a secret scan, a dependency audit and CodeQL security analysis.

## Why not use AI?

Everything on these screens has an exact answer: which tickets match a filter, who may change one, and which status comes next. Fixed rules give the same answer every time, cost nothing per use and can be tested. Suggesting how to resolve a ticket is different, and a separate service is planned for that. This app will show its suggestions, and will work fully without them.

## Known limits

- The customer filter needs the full name, because ticket_service matches names exactly. The box suggests the names that exist.
- Agents see colleagues as numbers, such as "Agent 3", unless ticket_service offers the `/agents` endpoint. Admins always see names.
- The notes from past resolution decisions are not shown, because ticket_service stores them but does not return them.

## License

[MIT](LICENSE)
