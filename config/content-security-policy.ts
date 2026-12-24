import type { Plugin } from 'vite';

/**
 * The policy for the built page. The login token is kept in session storage, where any script on
 * the page could read it, so only this app's own scripts may run and only the API may be called.
 */
export function buildPolicy(apiBaseUrl: string): string {
  const connect = ["'self'"];
  if (!apiBaseUrl.startsWith('/')) {
    const url = new URL(apiBaseUrl);
    const isLocal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol !== 'https:' && !isLocal) {
      throw new Error('VITE_API_BASE_URL must use https, because logins are sent to it');
    }
    connect.push(url.origin);
  }
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    `connect-src ${connect.join(' ')}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

/** Adds the policy to the built page only. The dev server needs inline scripts to reload. */
export function contentSecurityPolicy(apiBaseUrl: string): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: buildPolicy(apiBaseUrl) },
        injectTo: 'head-prepend',
      },
    ],
  };
}
