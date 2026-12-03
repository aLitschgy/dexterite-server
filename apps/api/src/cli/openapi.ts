// SPDX-License-Identifier: AGPL-3.0-only
// Writes the OpenAPI document of the API, or checks that the committed one is up to date.
//   openapi [path]          writes the document (default: openapi.json at the repository root)
//   openapi --check [path]  exits with an error when the file differs
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildApp } from '../app.ts';
import { loadConfig } from '../config.ts';
import { createDatabase } from '../db/database.ts';

const args = process.argv.slice(2);
const check = args.includes('--check');
const path =
  args.find((arg) => !arg.startsWith('--')) ??
  fileURLToPath(new URL('../../../../openapi.json', import.meta.url));

const rootPackage = JSON.parse(
  await readFile(new URL('../../../../package.json', import.meta.url), 'utf8'),
) as { version: string };

// The routes are only listed: the database is never reached (the pool connects lazily).
const config = {
  ...loadConfig({ DATABASE_URL: 'postgres://localhost/unused' }),
  logLevel: 'silent',
};
const db = createDatabase(config.databaseUrl);
const app = await buildApp({ config, db });
await app.ready();
const document = app.swagger() as { info: { version: string } };
document.info.version = rootPackage.version;
const text = `${JSON.stringify(document, null, 2)}\n`;
await app.close();
await db.destroy();

if (check) {
  const current = await readFile(path, 'utf8').catch(() => '');
  if (current !== text) {
    console.error(`${path} is out of date: run "pnpm openapi" and commit the result.`);
    process.exit(1);
  }
  console.log(`${path} is up to date.`);
} else {
  await writeFile(path, text);
  console.log(`Wrote ${path}`);
}
