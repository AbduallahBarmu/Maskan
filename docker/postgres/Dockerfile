# PostgreSQL 17 with PostGIS, from the official postgres image and PostgreSQL's own
# Debian packages. Builds on Apple Silicon and on x86 servers alike (D-32, D-3).
FROM postgres:17-bookworm

RUN apt-get update \
  && apt-get install -y --no-install-recommends postgresql-17-postgis-3 \
  && rm -rf /var/lib/apt/lists/*

# Runs once, when the data volume is empty.
COPY init.sql /docker-entrypoint-initdb.d/01-init.sql
