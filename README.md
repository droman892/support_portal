# support_portal

The web app for a support ticket system, built with React and TypeScript. It talks to [ticket_service](https://github.com/droman892/ticket_service), which owns all ticket data and rules, only through its API.

**Status:** in development. The staff side of the first release is built. The customer portal waits for customer accounts in ticket_service.

## Run it

Needs Node 22 or later.

```bash
npm ci
npm run dev
```

## Checks

| Task                                 | Command                              |
| ------------------------------------ | ------------------------------------ |
| Format, lint, types and tests        | `npm run check`                      |
| Accessibility, against the built app | `npm run build && npm run test:a11y` |
| Production build                     | `npm run build`                      |

The accessibility check needs a browser the first time: `npx playwright install chromium`.

Git hooks run the fast checks before each commit and push. The same checks run again on every pull request, along with a secret scan, a dependency audit and CodeQL security analysis.

## License

[MIT](LICENSE)
