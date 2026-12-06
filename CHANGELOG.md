# Changelog

Versions follow [semantic versioning](https://semver.org); the public API (`openapi.json`)
follows the version of this repository. Image: `alitschgy/dexterite` (API and webapp), on
Docker Hub; the database runs on the official `postgres:18-alpine` image.

## [0.1.1] - 2026-12-06

### Changed

- The database is the official `postgres:18-alpine` image: PostGIS and pgvector are no longer
  used, and `alitschgy/dexterite-db` is no longer published. Observation locations are stored
  as latitude and longitude columns. An instance created with 0.1.0 must start from an empty
  database (`docker compose down -v` deletes it), then import the reference data again.

## [0.1.0] - 2026-12-04

First release: a dex kept by hand, without photos or identification yet.

### Added

- Accounts: first administrator created on first launch, sign-up with invitation links only,
  sessions in an `HttpOnly` cookie, password change, data export, account deletion.
- Species search on common names (English, French) and scientific names, from a reference
  bundle of GBIF and Wikidata data imported with `import-reference`.
- Observations checked off by hand, with date, optional position and precision, notes, and a
  place name from an optional Photon-compatible reverse geocoder.
- The dex: species seen, by group and period, with a summary; species pages; a map of the
  observations (OpenFreeMap tiles).
- Administration: overview with the versions of the app, users and invitation links,
  reference data and its history, instance settings (name, contact, sessions, default
  language, geocoder). The update of the reference data from the administration is shown as
  coming soon.
- Webapp in English and French, light and dark themes, from phone to desktop.
- Docker images for amd64 and arm64; the `app` image serves the API and the webapp.
