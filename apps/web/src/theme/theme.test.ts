// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { readPreference, resolveTheme, THEME_STORAGE_KEY, writePreference } from './theme.ts';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    data,
  };
}

describe('theme preference', () => {
  it('defaults to the system theme', () => {
    expect(readPreference(memoryStorage())).toBe('system');
    expect(readPreference(undefined)).toBe('system');
  });

  it('ignores invalid stored values', () => {
    expect(readPreference(memoryStorage({ [THEME_STORAGE_KEY]: 'sepia' }))).toBe('system');
  });

  it('falls back to the system theme when storage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied');
      },
    };
    expect(readPreference(broken)).toBe('system');
  });

  it('stores light and dark, and forgets the choice for system', () => {
    const storage = memoryStorage();
    writePreference(storage, 'dark');
    expect(storage.data.get(THEME_STORAGE_KEY)).toBe('dark');
    expect(readPreference(storage)).toBe('dark');
    writePreference(storage, 'system');
    expect(storage.data.has(THEME_STORAGE_KEY)).toBe(false);
  });

  it('resolves the system preference with the system theme', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });
});
