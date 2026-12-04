// SPDX-License-Identifier: AGPL-3.0-only
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';
import { createDatabase } from './db/database.ts';
import { migrateToLatest } from './db/migrate.ts';
import { waitForDatabase } from './db/wait.ts';

const config = loadConfig();
const db = createDatabase(config.databaseUrl);
const app = await buildApp({ config, db });

await waitForDatabase(db, {
  onRetry: (error) => {
    app.log.info({ code: (error as { code?: string }).code }, 'Waiting for the database');
  },
});
if (config.migrateOnStart) {
  const applied = await migrateToLatest(db);
  app.log.info({ applied }, 'Database migrations up to date');
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    app.log.info({ signal }, 'Shutting down');
    void app
      .close()
      .then(() => db.destroy())
      .then(() => process.exit(0));
  });
}

await app.listen({ host: config.host, port: config.port });
