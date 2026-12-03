// SPDX-License-Identifier: AGPL-3.0-only
// Fails when a source file has no SPDX license header in its first lines.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const HEADER = 'SPDX-License-Identifier: AGPL-3.0-only';
const SOURCE = /\.(?:[cm]?[jt]sx?|css|html|sql|sh)$|(?:^|\/)Dockerfile$/;
const HEAD_LINES = 5;

const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter((file) => SOURCE.test(file));

const missing = files.filter((file) => {
  try {
    return !readFileSync(file, 'utf8').split('\n', HEAD_LINES).join('\n').includes(HEADER);
  } catch {
    return false; // deleted from the working tree but still in the index
  }
});

if (missing.length > 0) {
  console.error(`Missing "${HEADER}" header in:\n${missing.map((f) => `  ${f}`).join('\n')}`);
  process.exit(1);
}
console.log(`SPDX headers present in ${files.length} source files.`);
