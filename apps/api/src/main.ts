import { bootstrap } from './bootstrap';
import { BootError } from './modules/platform/boot/boot-error';

// The container always listens on 8080. SCRIBA_E2E_PORT moves the listen port for the e2e suite only,
// so the suite can run where 8080 is taken. SCRIBA_PORT is the host publish port and is not read here.
function listenPort(): number {
  const raw = process.env.SCRIBA_E2E_PORT;
  if (raw === undefined) return 8080;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new BootError(`SCRIBA_E2E_PORT must be a port number, not "${raw}"`);
  }
  return port;
}

async function main(): Promise<void> {
  try {
    const port = listenPort();
    const app = await bootstrap();
    app.enableShutdownHooks([], { useProcessExit: true });
    await app.listen(port, '0.0.0.0');
  } catch (error) {
    if (error instanceof BootError) {
      process.stderr.write(`${error.message}\n`);
      process.exit(1);
    }
    throw error;
  }
}

void main();
