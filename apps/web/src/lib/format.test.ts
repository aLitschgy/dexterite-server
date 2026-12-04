// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { formatRelative, fromLocalInput, periodRange, toLocalInput } from './format.ts';

describe('datetime-local values', () => {
  it('round-trips a local date', () => {
    const date = new Date(2026, 11, 3, 9, 5);
    expect(toLocalInput(date)).toBe('2026-12-03T09:05');
    expect(fromLocalInput('2026-12-03T09:05')).toBe(date.toISOString());
  });

  it('rejects values that are not dates', () => {
    expect(fromLocalInput('')).toBeNull();
    expect(fromLocalInput('yesterday')).toBeNull();
    expect(fromLocalInput('2026-13-45T99:99')).toBeNull();
  });
});

describe('periodRange', () => {
  const now = new Date('2026-12-03T15:00:00Z');

  it('has no bounds for all time', () => {
    expect(periodRange('all', now)).toEqual({});
  });

  it('starts on January 1st for this year', () => {
    expect(periodRange('year', now)).toEqual({ from: '2026-01-01', to: '2026-12-03' });
  });

  it('covers 30 days, today included', () => {
    expect(periodRange('month', now)).toEqual({ from: '2026-11-04', to: '2026-12-03' });
  });
});

describe('formatRelative', () => {
  const now = new Date('2026-12-03T12:00:00Z');
  const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
  const HOUR = 60 * 60 * 1000;

  it('picks minutes, hours or days', () => {
    expect(formatRelative(at(-5 * 60 * 1000), 'en', now)).toBe('5 minutes ago');
    expect(formatRelative(at(3 * HOUR), 'en', now)).toBe('in 3 hours');
    expect(formatRelative(at(5 * 24 * HOUR), 'en', now)).toBe('in 5 days');
    expect(formatRelative(at(-24 * HOUR), 'en', now)).toBe('yesterday');
    expect(formatRelative(at(2 * 24 * HOUR), 'fr', now)).toBe('après-demain');
  });
});
