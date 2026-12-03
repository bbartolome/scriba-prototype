import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import {
  startMockOpenAI,
  type MockOpenAI,
} from '../fixtures/mock-openai/server.mjs';
import { e2ePort, e2eOrigin } from './origin.js';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
// Boots the built API on the port passed to it, as main.ts does on 8080 (see start-api.cjs).
const apiStarter = fileURLToPath(new URL('./start-api.cjs', import.meta.url));
const apiPort = e2ePort;
const apiBase = e2eOrigin;
const healthTimeoutMs = 60_000;

export default async function globalSetup(): Promise<() => Promise<void>> {
  await assertPortFree(apiPort);
  buildWorkspaces();

  const library = await mkdtemp(join(tmpdir(), 'scriba-e2e-'));
  console.log(`e2e: library ${library}`);
  process.env.SCRIBA_E2E_LIBRARY = library;

  const api = startApi(library);
  let mock: MockOpenAI | undefined;
  const teardown = (): Promise<void> => stop(api, mock, library);
  try {
    mock = await startMockOpenAI();
    console.log(`e2e: mock OpenAI at ${mock.baseUrl}`);
    process.env.SCRIBA_E2E_MOCK_URL = mock.baseUrl;
    await checkMock(mock.baseUrl);
    await waitForHealth(api);
  } catch (error) {
    await teardown();
    throw error;
  }
  return teardown;
}

// The API binds the e2e port on every interface, so a server already there would pass the health wait.
function assertPortFree(port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', (error: NodeJS.ErrnoException) => {
      reject(
        error.code === 'EADDRINUSE'
          ? new Error(`port ${port} is in use`)
          : error,
      );
    });
    probe.listen(port, '0.0.0.0', () => {
      probe.close(() => resolve());
    });
  });
}

function buildWorkspaces(): void {
  // The API imports contracts from its dist folder, so contracts builds first.
  for (const workspace of [
    '@bbartolome/scriba-contracts',
    '@bbartolome/scriba-api',
    '@bbartolome/scriba-web',
  ]) {
    execFileSync('npm', ['run', 'build', '-w', workspace], {
      cwd: repoRoot,
      stdio: 'inherit',
    });
  }
}

function startApi(library: string): ChildProcess {
  return spawn(process.execPath, [apiStarter, String(apiPort)], {
    cwd: repoRoot,
    env: {
      PATH: process.env.PATH ?? '',
      // SCRIBA_PORT sets the origins the API accepts and the setup URL, so it must name the port the suite uses.
      SCRIBA_PORT: String(apiPort),
      SCRIBA_BOOKS_DIR: library,
      SCRIBA_PACKS_DIR: join(repoRoot, 'packages/packs'),
      SCRIBA_EXAMPLES_DIR: join(repoRoot, 'examples'),
    },
    stdio: 'inherit',
  });
}

// The probe is itself a recorded request, so the reset clears its record before any test runs.
async function checkMock(baseUrl: string): Promise<void> {
  const models = await fetch(`${baseUrl}/scenario/tool-call/v1/models`);
  await models.text();
  if (models.status !== 200)
    throw new Error(`mock models probe returned ${models.status}`);
  const reset = await fetch(`${baseUrl}/__mock/scenarios/tool-call/reset`, {
    method: 'POST',
  });
  await reset.text();
  if (reset.status !== 204)
    throw new Error(`mock reset returned ${reset.status}`);
}

async function waitForHealth(api: ChildProcess): Promise<void> {
  const deadline = Date.now() + healthTimeoutMs;
  while (!(await isHealthy())) {
    if (api.exitCode !== null || api.signalCode !== null) {
      throw new Error(
        `API exited before it was ready (code ${api.exitCode}, signal ${api.signalCode})`,
      );
    }
    if (Date.now() >= deadline)
      throw new Error('API did not report healthy within 60 s');
    await sleep(200);
  }
  console.log(`e2e: API ready at ${apiBase}/healthz`);
}

async function isHealthy(): Promise<boolean> {
  try {
    const response = await fetch(`${apiBase}/healthz`);
    const body = (await response.json().catch(() => ({}))) as {
      status?: unknown;
    };
    return response.status === 200 && body.status === 'ok';
  } catch {
    return false;
  }
}

async function stop(
  api: ChildProcess,
  mock: MockOpenAI | undefined,
  library: string,
): Promise<void> {
  if (api.exitCode === null && api.signalCode === null) {
    const exited = once(api, 'exit');
    api.kill('SIGTERM');
    await exited;
  }
  await mock?.close();
  await rm(library, { recursive: true, force: true });
}
