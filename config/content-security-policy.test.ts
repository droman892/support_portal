import { describe, expect, it } from 'vitest';

import { buildPolicy } from './content-security-policy';

describe('buildPolicy', () => {
  it('allows only this site when the API is on the same address', () => {
    expect(buildPolicy('/api')).toContain("connect-src 'self';");
  });

  it('allows the origin of a hosted API, without its path', () => {
    expect(buildPolicy('https://tickets.example.com/v1')).toContain(
      "connect-src 'self' https://tickets.example.com;",
    );
  });

  it('refuses an API address that would send logins unencrypted', () => {
    expect(() => buildPolicy('http://tickets.example.com')).toThrow('must use https');
  });

  it('allows plain http on this computer', () => {
    expect(buildPolicy('http://localhost:8000')).toContain('http://localhost:8000');
  });

  it('never allows inline or evaluated scripts', () => {
    expect(buildPolicy('/api')).not.toMatch(/unsafe/);
  });
});
