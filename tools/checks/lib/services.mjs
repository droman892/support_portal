// Required-service reachability (config.services). A service is "up" if a TCP connection succeeds.
import { connect } from 'node:net';

function probe(host, port, timeoutMs) {
  return new Promise((resolve) => {
    const sock = connect({ host, port: Number(port) });
    const done = (ok) => {
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs, () => done(false));
    sock.once('connect', () => done(true));
    sock.once('error', () => done(false));
  });
}

/** Returns the services that are down: [{ name, host, port, start }]. */
export async function downServices(services = [], { gates = null, timeoutMs = 1500 } = {}) {
  const relevant = services.filter(
    (s) => !gates || !s.requiredFor?.length || s.requiredFor.some((g) => gates.includes(g)),
  );
  const results = await Promise.all(
    relevant.map(async (s) => {
      const [host, port] = s.host?.includes(':') && !s.port ? s.host.split(':') : [s.host, s.port];
      const ok = await probe(host || 'localhost', port, s.timeoutMs || timeoutMs);
      return ok ? null : { ...s, host: host || 'localhost', port };
    }),
  );
  return results.filter(Boolean);
}
