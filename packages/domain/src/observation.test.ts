// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  applyObservationPatch,
  isObservableRank,
  normalizeNotes,
  observationIssues,
  validateObservationInput,
} from './observation.ts';

const now = new Date('2026-06-01T12:00:00Z');
const valid = {
  taxonId: 42,
  observedAt: '2026-05-31T08:15:00+02:00',
  location: { latitude: 48.85, longitude: 2.35 },
  locationPrecision: 25,
  notes: '  Drumming on an oak.  ',
};

describe('validateObservationInput', () => {
  it('accepts a complete observation and normalizes it', () => {
    expect(validateObservationInput(valid, now)).toEqual({
      ok: true,
      value: { ...valid, notes: 'Drumming on an oak.' },
    });
  });

  it('fills in the optional fields with null', () => {
    expect(validateObservationInput({ taxonId: 42, observedAt: valid.observedAt }, now)).toEqual({
      ok: true,
      value: {
        taxonId: 42,
        observedAt: valid.observedAt,
        location: null,
        locationPrecision: null,
        notes: null,
      },
    });
  });

  it('reports schema errors by field', () => {
    const result = validateObservationInput(
      { ...valid, taxonId: 0, observedAt: 'yesterday', location: { latitude: 91, longitude: 0 } },
      now,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.issues).toEqual(
      expect.arrayContaining([
        { path: '/taxonId', code: 'minimum' },
        { path: '/observedAt', code: 'format' },
        { path: '/location/latitude', code: 'maximum' },
      ]),
    );
  });

  it('rejects unknown fields, such as the method', () => {
    const result = validateObservationInput({ ...valid, method: 'photo' }, now);
    expect(result.ok).toBe(false);
  });

  it('rejects an observation in the future, with some clock skew allowed', () => {
    const soon = new Date(now.getTime() + 5 * 60 * 1000).toISOString();
    const later = new Date(now.getTime() + 60 * 60 * 1000).toISOString();
    expect(validateObservationInput({ ...valid, observedAt: soon }, now).ok).toBe(true);
    expect(validateObservationInput({ ...valid, observedAt: later }, now)).toEqual({
      ok: false,
      issues: [{ path: '/observedAt', code: 'inFuture' }],
    });
  });

  it('rejects dates before 1800 and a precision without a location', () => {
    expect(
      observationIssues({ observedAt: '1799-12-31T23:59:59Z', locationPrecision: 10 }, now),
    ).toEqual([
      { path: '/observedAt', code: 'tooEarly' },
      { path: '/locationPrecision', code: 'requiresLocation' },
    ]);
  });
});

describe('applyObservationPatch', () => {
  const current = { ...valid, notes: 'Drumming.' };

  it('changes only the fields given', () => {
    expect(applyObservationPatch(current, { notes: ' Two of them. ' })).toEqual({
      ...current,
      notes: 'Two of them.',
    });
  });

  it('clears the precision with the location', () => {
    const next = applyObservationPatch(current, { location: null });
    expect(next).toMatchObject({ location: null, locationPrecision: null });
    expect(observationIssues(next, now)).toEqual([]);
  });

  it('keeps an explicit precision so that the rules can reject it', () => {
    const next = applyObservationPatch(current, { location: null, locationPrecision: 10 });
    expect(observationIssues(next, now)).toEqual([
      { path: '/locationPrecision', code: 'requiresLocation' },
    ]);
  });
});

describe('rules', () => {
  it('only species can be checked off', () => {
    expect(isObservableRank('species')).toBe(true);
    expect(isObservableRank('genus')).toBe(false);
  });

  it('stores empty notes as null', () => {
    expect(normalizeNotes('   ')).toBeNull();
    expect(normalizeNotes(undefined)).toBeNull();
    expect(normalizeNotes(' ok ')).toBe('ok');
  });
});
