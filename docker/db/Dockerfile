# SPDX-License-Identifier: AGPL-3.0-only
# PostgreSQL 18 with PostGIS 3.7 and pgvector, the `db` image of Dextérité.
FROM postgis/postgis:18-3.7

ARG PGVECTOR_VERSION=0.8.7
RUN apt-get update \
    && apt-get install -y --no-install-recommends "postgresql-18-pgvector=${PGVECTOR_VERSION}*" \
    && rm -rf /var/lib/apt/lists/*
