// SPDX-License-Identifier: AGPL-3.0-only
// Usage: import-reference <bundle directory>. Loads a reference bundle built by
// `dexterite export bundle` (dexterite-inference) into the database given by DATABASE_URL.
import { resolve } from 'node:path';
import pg from 'pg';
import { BundleError, openBundle } from '../reference/bundle.ts';
import { importBundle } from '../reference/import.ts';

const argument = process.argv[2];
if (!argument) {
  console.error('Usage: import-reference <bundle directory>');
  process.exit(2);
}
// `pnpm --filter` runs the script in apps/api: a relative path is meant from where the
// command was typed, which pnpm gives in INIT_CWD.
const directory = resolve(process.env.INIT_CWD ?? process.cwd(), argument);
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error(
    'DATABASE_URL is required, e.g. postgres://dexterite:dexterite@localhost:5432/dexterite',
  );
  process.exit(2);
}

const client = new pg.Client({ connectionString: databaseUrl });
let connected = false;
try {
  const bundle = await openBundle(directory);
  console.log(`Importing reference bundle ${bundle.manifest.version} from ${directory}`);
  const started = Date.now();
  await client.connect();
  connected = true;
  const summary = await importBundle(client, bundle);
  console.log(JSON.stringify(summary, null, 2));
  console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
} catch (error) {
  if (error instanceof BundleError) {
    console.error(error.message);
    process.exitCode = 1;
  } else {
    throw error;
  }
} finally {
  if (connected) await client.end();
}
