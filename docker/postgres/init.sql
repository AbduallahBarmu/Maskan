-- Run once on a new, empty database (local, test and server alike).
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS citext;
-- A second database for automated tests, so `npm test` never touches your local data.
CREATE DATABASE maskan_test;
\connect maskan_test
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS citext;
