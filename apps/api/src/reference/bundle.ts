// SPDX-License-Identifier: AGPL-3.0-only
// Reads and checks a reference bundle (dexterite-inference, docs/reference-bundle.md).
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';

export const BUNDLE_FORMAT = 'dexterite-reference';
export const BUNDLE_FORMAT_VERSION = 1;

/** Columns of each file in format version 1, in file order. */
export const BUNDLE_COLUMNS = {
  'taxon.csv.gz': [
    'gbif_key',
    'parent_key',
    'rank',
    'scientific_name',
    'authorship',
    'wikidata_qid',
    'display_group',
    'photo_observations',
  ],
  'taxon_name.csv.gz': ['gbif_key', 'lang', 'name', 'is_preferred', 'source', 'author', 'license'],
  'dataset.csv.gz': ['source', 'title', 'role', 'license', 'doi', 'url'],
} as const;

export type BundleFile = keyof typeof BUNDLE_COLUMNS;

export interface BundleFileInfo {
  sha256: string;
  rows: number;
  columns: string[];
}

export interface BundleManifest {
  format: typeof BUNDLE_FORMAT;
  format_version: number;
  version: string;
  files: Record<BundleFile, BundleFileInfo>;
  [field: string]: unknown;
}

export interface Bundle {
  directory: string;
  manifest: BundleManifest;
  path(file: BundleFile): string;
}

export class BundleError extends Error {
  override name = 'BundleError';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkManifest(value: unknown): BundleManifest {
  if (!isRecord(value)) throw new BundleError('manifest.json is not a JSON object');
  if (value.format !== BUNDLE_FORMAT) {
    throw new BundleError(`Not a reference bundle: format is ${JSON.stringify(value.format)}`);
  }
  if (value.format_version !== BUNDLE_FORMAT_VERSION) {
    throw new BundleError(
      `Unsupported bundle format version ${JSON.stringify(value.format_version)} ` +
        `(this server reads version ${BUNDLE_FORMAT_VERSION})`,
    );
  }
  if (typeof value.version !== 'string' || value.version === '') {
    throw new BundleError('manifest.json has no version');
  }
  const files = value.files;
  if (!isRecord(files)) throw new BundleError('manifest.json has no files');
  for (const [file, expected] of Object.entries(BUNDLE_COLUMNS)) {
    const info = files[file];
    if (
      !isRecord(info) ||
      typeof info.sha256 !== 'string' ||
      !/^[0-9a-f]{64}$/.test(info.sha256) ||
      typeof info.rows !== 'number' ||
      !Number.isInteger(info.rows) ||
      !Array.isArray(info.columns)
    ) {
      throw new BundleError(`manifest.json: missing or invalid entry for ${file}`);
    }
    // Format version 1 allows columns added at the end; the known ones must come first.
    const known = info.columns.slice(0, expected.length);
    if (known.join(',') !== expected.join(',')) {
      throw new BundleError(
        `${file}: expected columns ${expected.join(', ')}, got ${info.columns.join(', ')}`,
      );
    }
  }
  return value as BundleManifest;
}

async function sha256(path: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

/** Reads the manifest of a bundle directory and checks the checksum of every file. */
export async function openBundle(directory: string): Promise<Bundle> {
  let raw: string;
  try {
    raw = await readFile(join(directory, 'manifest.json'), 'utf8');
  } catch (error) {
    throw new BundleError(`Cannot read ${join(directory, 'manifest.json')}`, { cause: error });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new BundleError('manifest.json is not valid JSON', { cause: error });
  }
  const manifest = checkManifest(parsed);
  const path = (file: BundleFile) => join(directory, file);

  for (const file of Object.keys(BUNDLE_COLUMNS) as BundleFile[]) {
    let actual: string;
    try {
      actual = await sha256(path(file));
    } catch (error) {
      throw new BundleError(`Cannot read ${path(file)}`, { cause: error });
    }
    if (actual !== manifest.files[file].sha256) {
      throw new BundleError(`${file}: SHA-256 mismatch (file changed or corrupted)`);
    }
  }
  return { directory, manifest, path };
}
