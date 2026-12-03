// The port the e2e API listens on. It is 8080 unless SCRIBA_E2E_PORT moves it, so the suite can run where 8080
// is taken. global-setup.ts starts the API on this port (e2e/harness/start-api.cjs) and passes it on as
// SCRIBA_PORT, which sets the origins the API accepts. Every spec that sends an origin header takes it from here.
const raw = process.env.SCRIBA_E2E_PORT ?? '8080';
const port = Number(raw);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`SCRIBA_E2E_PORT must be a port number, not "${raw}"`);
}

export const e2ePort = port;
export const e2eOrigin = `http://127.0.0.1:${port}`;
