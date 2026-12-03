// SPDX-License-Identifier: AGPL-3.0-only
// Usage: migrate [up|down]. "up" (default) applies pending migrations, "down" reverts the last one.
import { createDatabase } from '../db/database.ts';
import { migrateDown, migrateToLatest } from '../db/migrate.ts';

const command = process.argv[2] ?? 'up';
if (command !== 'up' && command !== 'down') {
  console.error(`Unknown command "${command}". Usage: migrate [up|down]`);
  process.exit(2);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is required');
  process.exit(2);
}

const db = createDatabase(databaseUrl, { maxConnections: 1 });
try {
  const names = command === 'up' ? await migrateToLatest(db) : await migrateDown(db);
  const verb = command === 'up' ? 'Applied' : 'Reverted';
  console.log(names.length > 0 ? `${verb}: ${names.join(', ')}` : 'Nothing to do');
} finally {
  await db.destroy();
}
