// SPDX-License-Identifier: AGPL-3.0-only
// Observations: what a user saw, when and where.
import { type Static, type TSchema, Type } from 'typebox';
import { LANGUAGE_CODE_PATTERN } from './language.ts';
import { TaxonSummarySchema, type TaxonRank } from './taxon.ts';
import { checkSchema, type Issue, type Validated } from './validation.ts';

export const OBSERVATION_METHODS = ['manual', 'photo'] as const;
export type ObservationMethod = (typeof OBSERVATION_METHODS)[number];

/** Ranks a user can check off. The dex counts species only. */
export const OBSERVABLE_RANKS: readonly TaxonRank[] = ['species'];

export function isObservableRank(rank: TaxonRank): boolean {
  return OBSERVABLE_RANKS.includes(rank);
}

export const NOTES_MAX_LENGTH = 2000;
/** Largest accepted location uncertainty, in metres. */
export const LOCATION_PRECISION_MAX = 100_000;
/** Earliest accepted observation date. */
export const OBSERVED_AT_MIN = '1800-01-01T00:00:00Z';
/** Accepted clock difference between the device and the server for "now". */
export const CLOCK_SKEW_MS = 10 * 60 * 1000;

export const LocationSchema = Type.Object(
  {
    latitude: Type.Number({ minimum: -90, maximum: 90 }),
    longitude: Type.Number({ minimum: -180, maximum: 180 }),
  },
  { $id: 'Location', additionalProperties: false },
);
export type Location = Static<typeof LocationSchema>;

const nullable = <S extends TSchema>(schema: S) => Type.Union([schema, Type.Null()]);

const observationFields = {
  taxonId: Type.Integer({ minimum: 1 }),
  observedAt: Type.String({ format: 'date-time' }),
  location: nullable(LocationSchema),
  /** Uncertainty radius of the location, in metres. Requires a location. */
  locationPrecision: nullable(Type.Integer({ minimum: 1, maximum: LOCATION_PRECISION_MAX })),
  notes: nullable(Type.String({ maxLength: NOTES_MAX_LENGTH })),
};

/** Body of a new manual observation. Omitted optional fields are null. */
export const ObservationInputSchema = Type.Object(
  {
    taxonId: observationFields.taxonId,
    observedAt: observationFields.observedAt,
    location: Type.Optional(observationFields.location),
    locationPrecision: Type.Optional(observationFields.locationPrecision),
    notes: Type.Optional(observationFields.notes),
  },
  { $id: 'ObservationInput', additionalProperties: false },
);
export type ObservationInput = Static<typeof ObservationInputSchema>;

/** Body of an observation change: only the fields given are changed. */
export const ObservationPatchSchema = Type.Object(
  {
    taxonId: Type.Optional(observationFields.taxonId),
    observedAt: Type.Optional(observationFields.observedAt),
    location: Type.Optional(observationFields.location),
    locationPrecision: Type.Optional(observationFields.locationPrecision),
    notes: Type.Optional(observationFields.notes),
  },
  { $id: 'ObservationPatch', additionalProperties: false, minProperties: 1 },
);
export type ObservationPatch = Static<typeof ObservationPatchSchema>;

export const ObservationSchema = Type.Object(
  {
    id: Type.String({ format: 'uuid' }),
    taxon: TaxonSummarySchema,
    observedAt: Type.String({ format: 'date-time' }),
    location: observationFields.location,
    locationPrecision: observationFields.locationPrecision,
    method: Type.Enum(OBSERVATION_METHODS),
    notes: observationFields.notes,
    /** Name of the place, from the reverse geocoder of the instance; null without one. */
    placeName: nullable(Type.String()),
    createdAt: Type.String({ format: 'date-time' }),
    updatedAt: Type.String({ format: 'date-time' }),
  },
  { $id: 'Observation', additionalProperties: false },
);
export type Observation = Static<typeof ObservationSchema>;

export const OBSERVATION_LIST_LIMIT_MAX = 100;

export const ObservationListQuerySchema = Type.Object(
  {
    taxonId: Type.Optional(Type.Integer({ minimum: 1 })),
    limit: Type.Optional(
      Type.Integer({ minimum: 1, maximum: OBSERVATION_LIST_LIMIT_MAX, default: 50 }),
    ),
    offset: Type.Optional(Type.Integer({ minimum: 0, default: 0 })),
    lang: Type.Optional(Type.String({ pattern: LANGUAGE_CODE_PATTERN })),
  },
  { $id: 'ObservationListQuery', additionalProperties: false },
);
export type ObservationListQuery = Static<typeof ObservationListQuerySchema>;

/** Observations, most recent first. */
export const ObservationListSchema = Type.Object(
  { items: Type.Array(ObservationSchema), total: Type.Integer({ minimum: 0 }) },
  { $id: 'ObservationList', additionalProperties: false },
);
export type ObservationList = Static<typeof ObservationListSchema>;

/** The fields of an observation once a patch is applied, as checked by `observationIssues`. */
export interface ObservationFields {
  taxonId?: number;
  observedAt: string;
  location?: Location | null | undefined;
  locationPrecision?: number | null | undefined;
  notes?: string | null | undefined;
}

/**
 * Rules the schema cannot express. `now` is the server (or device) time. For a patch, call it on
 * the observation with the patch applied.
 */
export function observationIssues(observation: ObservationFields, now: Date): Issue[] {
  const issues: Issue[] = [];
  const observedAt = Date.parse(observation.observedAt);
  if (observedAt > now.getTime() + CLOCK_SKEW_MS) {
    issues.push({ path: '/observedAt', code: 'inFuture' });
  } else if (observedAt < Date.parse(OBSERVED_AT_MIN)) {
    issues.push({ path: '/observedAt', code: 'tooEarly' });
  }
  if (observation.locationPrecision != null && observation.location == null) {
    issues.push({ path: '/locationPrecision', code: 'requiresLocation' });
  }
  return issues;
}

/** Notes as stored: trimmed, and null when empty. */
export function normalizeNotes(notes: string | null | undefined): string | null {
  const trimmed = notes?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

/** Checks a new observation (schema, then `observationIssues`) and fills in the nulls. */
export function validateObservationInput(
  value: unknown,
  now: Date,
): Validated<Required<ObservationInput>> {
  const checked = checkSchema(ObservationInputSchema, value);
  if (!checked.ok) return checked;
  const issues = observationIssues(checked.value, now);
  if (issues.length > 0) return { ok: false, issues };
  const { taxonId, observedAt, location, locationPrecision, notes } = checked.value;
  return {
    ok: true,
    value: {
      taxonId,
      observedAt,
      location: location ?? null,
      locationPrecision: locationPrecision ?? null,
      notes: normalizeNotes(notes),
    },
  };
}

/** Applies a patch to the current fields; `undefined` keeps a field, `null` clears it. */
export function applyObservationPatch<T extends ObservationFields>(
  current: T,
  patch: ObservationPatch,
): T {
  const next = { ...current };
  for (const key of ['taxonId', 'observedAt', 'location', 'locationPrecision', 'notes'] as const) {
    if (patch[key] !== undefined) Object.assign(next, { [key]: patch[key] });
  }
  // Removing the location removes its precision.
  if (patch.location === null && patch.locationPrecision === undefined) {
    next.locationPrecision = null;
  }
  if (patch.notes !== undefined) next.notes = normalizeNotes(patch.notes);
  return next;
}
