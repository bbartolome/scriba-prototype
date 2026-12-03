'use strict';

// Starts the API for the e2e suite. It boots the same app as apps/api/src/main.ts, but listens on the port the
// harness passes in (SCRIBA_E2E_PORT, 8080 by default), so the suite can run where 8080 is taken. The container
// and main.ts keep 8080. bootstrap() does not listen; this file does, as main.ts does.
// global-setup.ts spawns it with the port as its first argument.

const { bootstrap } = require('../../apps/api/dist/bootstrap.js');

const port = Number(process.argv[2] ?? '8080');

bootstrap()
  .then((app) => {
    app.enableShutdownHooks([], { useProcessExit: true });
    return app.listen(port, '0.0.0.0');
  })
  .catch((error) => {
    process.stderr.write(`${error && error.message ? error.message : error}\n`);
    process.exit(1);
  });
