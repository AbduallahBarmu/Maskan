-- Extensions the schema needs, so a new server database works without manual steps.
CREATE EXTENSION IF NOT EXISTS postgis;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS citext;--> statement-breakpoint
-- For the availability_no_overlap exclusion constraint (room id with = inside a GiST index).
CREATE EXTENSION IF NOT EXISTS btree_gist;
