import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import {
  createServer as createHttpServer,
  request as httpRequest,
  type Server,
} from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  chromium,
  expect,
  test,
  type BrowserContext,
  type Page,
  type Response as PwResponse,
} from '@playwright/test';
import {
  HANDSHAKE_ROUTE,
  SETUP_AUTH_ERROR_STATUS,
  SETUP_PAGE_PATH,
} from '@bbartolome/scriba-contracts/setup-auth';
import {
  EVENTS_ROUTE,
  HEALTHZ_ROUTE,
  VERSION_ROUTE,
} from '@bbartolome/scriba-contracts/platform';
import { e2ePort } from '../harness/origin.js';

// Specs in this file run with a service worker. Every other spec blocks it (playwright.config.ts).
test.use({ serviceWorkers: 'allow' });

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const shellDir = join(repoRoot, 'apps', 'web', 'dist', 'scriba-web', 'browser');
const serviceWorkerConfig = join(repoRoot, 'apps', 'web', 'ngsw-config.json');
const ngswConfigCli = join(
  repoRoot,
  'node_modules',
  '@angular',
  'service-worker',
  'ngsw-config.js',
);
const apiPort = e2ePort;
const excludedPrefixes = ['/api/', '/healthz', '/events', '/setup'];

type ResponseRecord = {
  path: string;
  fromServiceWorker: boolean;
  serviceWorkerResponseSource?: string;
};

// Angular registers the worker when the app is stable (up to 30 s), then it claims the open page.
async function waitForController(page: Page): Promise<void> {
  const deadline = Date.now() + 60_000;
  const reloadAt = Date.now() + 30_000;
  let reloaded = false;
  while (Date.now() < deadline) {
    const controlled = await page.evaluate(
      () => navigator.serviceWorker.controller !== null,
    );
    if (controlled) return;
    if (!reloaded && Date.now() > reloadAt) {
      reloaded = true;
      await page.reload();
    }
    await page.waitForTimeout(500);
  }
  throw new Error('no service worker controls the page after 60 s');
}

function readSetupUrl(): Promise<string> {
  return readFile(
    join(process.env.SCRIBA_E2E_LIBRARY!, '.scriba', 'setup-url'),
    'utf8',
  ).then((text) => text.trim());
}

function recordResponses(page: Page, records: ResponseRecord[]): Promise<void> {
  return page
    .context()
    .newCDPSession(page)
    .then(async (cdp) => {
      await cdp.send('Network.enable');
      cdp.on(
        'Network.responseReceived',
        (event: {
          response: {
            url: string;
            fromServiceWorker?: boolean;
            serviceWorkerResponseSource?: string;
          };
        }) => {
          const response = event.response;
          records.push({
            path: new URL(response.url).pathname,
            fromServiceWorker: Boolean(response.fromServiceWorker),
            serviceWorkerResponseSource: response.serviceWorkerResponseSource,
          });
        },
      );
    });
}

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

// A static server for the app shell, so a test can swap the root for a second build.
type StaticServer = {
  url: string;
  setRoot(root: string): void;
  close(): Promise<void>;
  setDown(down: boolean): void;
};

async function startStaticServer(initialRoot: string): Promise<StaticServer> {
  let root = initialRoot;
  let down = false;
  const sockets = new Set<import('node:net').Socket>();
  const server: Server = createHttpServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === HEALTHZ_ROUTE) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    const relative = decodeURIComponent(url.pathname);
    const file = normalize(join(root, relative));
    if (!file.startsWith(root + sep) && file !== root) {
      res.writeHead(404).end();
      return;
    }
    // A path with no dot is a client route, so it answers the shell.
    const target = extname(relative) !== '' ? file : join(root, 'index.html');
    if (!existsSync(target)) {
      res.writeHead(404).end();
      return;
    }
    readFile(target).then(
      (body) => {
        res.writeHead(200, {
          'content-type':
            contentTypes[extname(target)] ?? 'application/octet-stream',
          'cache-control': 'no-cache',
        });
        res.end(body);
      },
      () => res.writeHead(500).end(),
    );
  });
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    if (down) socket.destroy();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    setRoot(next) {
      root = next;
    },
    setDown(next) {
      down = next;
      if (next) {
        for (const socket of sockets) socket.destroy();
      }
    },
    close() {
      return new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      });
    },
  };
}

test.describe('pwa', () => {
  test('criterion 1: installable on loopback and on an HTTPS tailnet-style name, standalone display', async () => {
    const workDir = await mkdtemp(join(tmpdir(), 'scriba-shl17-tls-'));
    const tlsName = 'scriba.shl17-test.ts.net';
    const keyPath = join(workDir, 'key.pem');
    const certPath = join(workDir, 'cert.pem');
    let context: BrowserContext | undefined;
    let proxy: import('node:https').Server | undefined;
    try {
      try {
        execFileSync(
          'openssl',
          [
            'req',
            '-x509',
            '-newkey',
            'rsa:2048',
            '-nodes',
            '-days',
            '1',
            '-subj',
            `/CN=${tlsName}`,
            '-addext',
            `subjectAltName=DNS:${tlsName}`,
            '-keyout',
            keyPath,
            '-out',
            certPath,
          ],
          { stdio: 'ignore' },
        );
      } catch (error) {
        throw new Error('openssl is needed to make the test certificate', {
          cause: error,
        });
      }
      const certPem = await readFile(certPath, 'utf8');
      const keyPem = await readFile(keyPath, 'utf8');
      const spki = new X509Certificate(certPem).publicKey.export({
        type: 'spki',
        format: 'der',
      });
      const spkiHash = createHash('sha256').update(spki).digest('base64');

      // The HTTPS name in front of the loopback API, as `tailscale serve` is (deploy/compose.yaml).
      proxy = createHttpsServer({ key: keyPem, cert: certPem }, (req, res) => {
        const upstream = httpRequest(
          {
            host: '127.0.0.1',
            port: apiPort,
            method: req.method,
            path: req.url,
            headers: { ...req.headers, host: `127.0.0.1:${apiPort}` },
          },
          (upstreamRes) => {
            res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
            upstreamRes.pipe(res);
          },
        );
        upstream.on('error', () => {
          if (!res.headersSent) res.writeHead(502);
          res.end();
        });
        req.pipe(upstream);
      });
      await new Promise<void>((resolve) =>
        proxy!.listen(0, '127.0.0.1', resolve),
      );
      const proxyPort = (proxy.address() as AddressInfo).port;

      const channelOrExecutable = process.env.SCRIBA_E2E_CHROMIUM
        ? { executablePath: process.env.SCRIBA_E2E_CHROMIUM }
        : { channel: 'chromium' as const };
      // A persistent context is a secure, installable context. The headless shell answers no check (F27).
      context = await chromium.launchPersistentContext(
        join(workDir, 'profile'),
        {
          ...channelOrExecutable,
          headless: true,
          args: [
            `--host-resolver-rules=MAP ${tlsName}:443 127.0.0.1:${proxyPort}`,
            `--ignore-certificate-errors-spki-list=${spkiHash}`,
          ],
        },
      );
      const page = context.pages()[0] ?? (await context.newPage());
      const cdp = await context.newCDPSession(page);

      // (a) Negative control: a document with no manifest must report an error.
      await page.goto(`http://127.0.0.1:${apiPort}${HEALTHZ_ROUTE}`);
      const control = await cdp.send('Page.getInstallabilityErrors');
      const controlIds = (
        control.installabilityErrors as { errorId: string }[]
      ).map((error) => error.errorId);
      if (controlIds.length === 0) {
        throw new Error('the browser runs no installability check');
      }
      expect(controlIds).toContain('no-manifest');

      // (b) Loopback.
      await page.goto(`http://127.0.0.1:${apiPort}/`);
      await waitForController(page);
      const loopback = await cdp.send('Page.getInstallabilityErrors');
      expect(loopback.installabilityErrors).toEqual([]);
      const loopbackManifest = await cdp.send('Page.getAppManifest');
      expect(loopbackManifest.errors).toEqual([]);

      // (c) HTTPS name.
      await page.goto(`https://${tlsName}/`);
      await waitForController(page);
      const tailnet = await cdp.send('Page.getInstallabilityErrors');
      expect(tailnet.installabilityErrors).toEqual([]);

      // (d) Standalone display, icons that answer as PNG.
      const manifest = await page.evaluate(async () => {
        const response = await fetch('/manifest.webmanifest');
        return { status: response.status, body: await response.json() };
      });
      expect(manifest.status).toBe(200);
      expect(manifest.body.display).toBe('standalone');
      expect(manifest.body.start_url).toBe('/');
      expect(manifest.body.scope).toBe('/');
      const icons: { src: string; sizes: string; purpose?: string }[] =
        manifest.body.icons;
      expect(icons.some((icon) => icon.sizes === '192x192')).toBe(true);
      expect(
        icons.some(
          (icon) =>
            icon.sizes === '512x512' &&
            (icon.purpose ?? 'any').split(' ').includes('any'),
        ),
      ).toBe(true);
      expect(
        icons.some(
          (icon) =>
            icon.sizes === '512x512' &&
            (icon.purpose ?? '').split(' ').includes('maskable'),
        ),
      ).toBe(true);
      for (const icon of icons) {
        const served = await page.evaluate(async (src) => {
          const response = await fetch(src);
          return {
            status: response.status,
            type: response.headers.get('content-type'),
          };
        }, icon.src);
        expect(served.status, icon.src).toBe(200);
        expect(served.type, icon.src).toContain('image/png');
      }
    } finally {
      await context?.close();
      await new Promise<void>((resolve) =>
        proxy ? proxy.close(() => resolve()) : resolve(),
      );
      await rm(workDir, { recursive: true, force: true });
    }
  });

  test('criterion 2: excluded paths are never served from cache, and streaming works after install', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const records: ResponseRecord[] = [];
    await recordResponses(page, records);

    await page.goto('/');
    await waitForController(page);
    await page.reload();
    await waitForController(page);

    // (a) The token URL reaches the server and sets the cookie.
    const setupUrl = await readSetupUrl();
    await page.goto(setupUrl);
    expect(new URL(page.url()).pathname).not.toBe(HANDSHAKE_ROUTE);
    const afterToken = await page.evaluate(async (route) => {
      const response = await fetch(route);
      return response.status;
    }, VERSION_ROUTE);
    expect(afterToken).toBe(200);

    // (b) A wrong token answers SETUP_TOKEN_INVALID.
    const wrong: PwResponse | null = await page.goto(
      `${HANDSHAKE_ROUTE}?token=wrong`,
    );
    expect(wrong?.status()).toBe(SETUP_AUTH_ERROR_STATUS.SETUP_TOKEN_INVALID);

    // (c) The setup page answers 200.
    const setupPage = await page.goto(SETUP_PAGE_PATH);
    expect(setupPage?.status()).toBe(200);

    // (d) The health route answers JSON, not the shell.
    const health = await page.goto(HEALTHZ_ROUTE);
    expect(health?.status()).toBe(200);
    expect((await health?.json())?.status).toBe('ok');

    // (e) Back on the app: the JSON routes answer 200.
    await page.goto('/');
    await waitForController(page);
    const json = await page.evaluate(
      async ([healthz, version]) => {
        const a = await fetch(healthz, { cache: 'no-store' });
        const b = await fetch(version);
        return [a.status, b.status];
      },
      [HEALTHZ_ROUTE, VERSION_ROUTE] as const,
    );
    expect(json).toEqual([200, 200]);

    // (f) Streaming: the hello envelope arrives on a new EventSource.
    const hello = await page.evaluate(
      (route) =>
        new Promise<{ module: string; type: string } | 'timeout'>((resolve) => {
          const source = new EventSource(route);
          const timer = setTimeout(() => {
            source.close();
            resolve('timeout');
          }, 10_000);
          source.onmessage = (event) => {
            clearTimeout(timer);
            source.close();
            resolve(JSON.parse(event.data));
          };
        }),
      EVENTS_ROUTE,
    );
    expect(hello).not.toBe('timeout');
    expect(hello).toMatchObject({ module: 'platform', type: 'hello' });

    // (g) Source check: each excluded prefix was fetched, none came from cache storage.
    for (const prefix of excludedPrefixes) {
      const matching = records.filter((record) =>
        prefix.endsWith('/')
          ? record.path.startsWith(prefix)
          : record.path === prefix,
      );
      expect(matching.length, prefix).toBeGreaterThan(0);
      for (const record of matching) {
        expect(record.serviceWorkerResponseSource, record.path).not.toBe(
          'cache-storage',
        );
      }
    }
    expect(
      records.some(
        (record) => record.serviceWorkerResponseSource === 'cache-storage',
      ),
    ).toBe(true);

    // (h) The cache holds no excluded path, and it holds the shell.
    const cached = await page.evaluate(async () => {
      const urls: string[] = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          urls.push(new URL(request.url).pathname);
        }
      }
      return urls;
    });
    for (const path of cached) {
      for (const prefix of excludedPrefixes) {
        expect(
          prefix.endsWith('/') ? path.startsWith(prefix) : path === prefix,
          path,
        ).toBe(false);
      }
    }
    expect(cached).toContain('/index.html');
    expect(cached.some((path) => /\/main-[^/]+\.js$/.test(path))).toBe(true);
  });

  test('criterion 3: an open installed app prompts a reload after a server update and runs the new bundle', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const workRoot = await mkdtemp(join(tmpdir(), 'scriba-shl17-update-'));
    const buildA = join(workRoot, 'a');
    const buildB = join(workRoot, 'b');
    const server = await startStaticServer(buildA);
    try {
      if (!existsSync(shellDir)) {
        throw new Error(`no production build at ${shellDir}`);
      }
      await cp(shellDir, buildA, { recursive: true });
      await cp(shellDir, buildB, { recursive: true });

      // Build B is made from build A (F32): A's main bundle plus one statement, and a new worker manifest.
      const indexB = await readFile(join(buildB, 'index.html'), 'utf8');
      const oldMain = /src="(main-[^"]+\.js)"/.exec(indexB)?.[1];
      if (!oldMain) throw new Error('build A has no main bundle');
      const mainText = await readFile(join(buildB, oldMain), 'utf8');
      await writeFile(
        join(buildB, 'main-shl17b.js'),
        `${mainText}\nconsole.info('scriba build B');\n`,
      );
      await unlink(join(buildB, oldMain));
      await writeFile(
        join(buildB, 'index.html'),
        indexB.split(oldMain).join('main-shl17b.js'),
      );
      execFileSync(
        process.execPath,
        [ngswConfigCli, buildB, serviceWorkerConfig],
        {
          cwd: '/',
          stdio: 'ignore',
        },
      );
      const manifestA = await readFile(join(buildA, 'ngsw.json'), 'utf8');
      const manifestB = await readFile(join(buildB, 'ngsw.json'), 'utf8');
      expect(manifestB).not.toBe(manifestA);

      const logs: string[] = [];
      page.on('console', (message) => logs.push(message.text()));
      await page.goto(`${server.url}/`);
      await waitForController(page);
      // The page must load through the worker, so the worker maps this client to version A.
      await page.reload();
      await waitForController(page);
      const before = await page
        .locator('script[src^="main-"]')
        .getAttribute('src');
      expect(before).toBe(oldMain);

      // Point the server at build B and fire the update trigger of the page (P9).
      server.setRoot(buildB);
      await page.evaluate(() =>
        document.dispatchEvent(new Event('visibilitychange')),
      );
      await expect(
        page.getByText('A new version of Scriba is ready.'),
      ).toBeVisible({ timeout: 60_000 });

      await Promise.all([
        page.waitForEvent('load', { timeout: 60_000 }),
        page.getByRole('button', { name: 'Reload' }).click(),
      ]);
      await expect
        .poll(() => page.locator('script[src^="main-"]').getAttribute('src'), {
          timeout: 30_000,
        })
        .toBe('main-shl17b.js');
      expect(logs).toContain('scriba build B');
    } finally {
      await server.close();
      await rm(workRoot, { recursive: true, force: true });
    }
  });

  test('offline: with the server down, the cached shell loads and shows Server unreachable', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const workRoot = await mkdtemp(join(tmpdir(), 'scriba-shl17-offline-'));
    const buildA = join(workRoot, 'a');
    const server = await startStaticServer(buildA);
    try {
      await cp(shellDir, buildA, { recursive: true });
      await page.goto(`${server.url}/`);
      await waitForController(page);

      // The service worker prefetches the app's files after it takes control. Going offline before every
      // file is in its cache would make the reload fail for reasons that are not the feature under test, so
      // wait until each file the manifest lists is cached.
      await expect
        .poll(
          () =>
            page.evaluate(async () => {
              const manifest = await (
                await fetch('/ngsw.json?ngsw-bypass')
              ).json();
              const urls: string[] = manifest.assetGroups[0].urls;
              const name = (await caches.keys()).find((n) =>
                n.includes(':assets:app:cache'),
              );
              if (!name) return urls.length;
              const cache = await caches.open(name);
              const hits = await Promise.all(urls.map((u) => cache.match(u)));
              return hits.filter((hit) => hit === undefined).length;
            }),
          { timeout: 60_000 },
        )
        .toBe(0);

      // The server destroys every new socket, as a network failure does.
      server.setDown(true);
      await page.reload();
      await expect(page.locator('app-frame a[href="/"]')).toBeVisible({
        timeout: 30_000,
      });
      await expect(page.getByText('Server unreachable')).toBeVisible({
        timeout: 30_000,
      });
      // The Studio setup menu's panel is a lazy chunk, so it must come from the cache offline too.
      await page
        .getByRole('button', { name: 'Studio setup', exact: true })
        .click();
      await expect(
        page.getByRole('menu', { name: 'Studio setup', exact: true }),
      ).toBeVisible();
      await page.keyboard.press('Escape');
    } finally {
      await server.close();
      await rm(workRoot, { recursive: true, force: true });
    }
  });
});
