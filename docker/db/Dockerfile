# SPDX-License-Identifier: AGPL-3.0-only
# PostgreSQL 18 with PostGIS 3.7 and pgvector, the `db` image of Dextérité.
# Built on the official image (amd64 and arm64; `postgis/postgis` is amd64 only), with the
# PostGIS and pgvector packages of the PostgreSQL apt repository it already uses.
FROM postgres:18-trixie

ARG POSTGIS_VERSION=3.7
ARG PGVECTOR_VERSION=0.8.7
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        "postgresql-${PG_MAJOR}-postgis-3=${POSTGIS_VERSION}*" \
        "postgresql-${PG_MAJOR}-postgis-3-scripts=${POSTGIS_VERSION}*" \
        "postgresql-${PG_MAJOR}-pgvector=${PGVECTOR_VERSION}*" \
    && rm -rf /var/lib/apt/lists/*
