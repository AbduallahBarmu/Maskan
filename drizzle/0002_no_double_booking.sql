-- No double booking (plan 4.2): two blocks on one room may never share a night.
-- daterange is [check in, check out), so a stay ending on the 5th and one starting on
-- the 5th do not overlap.
ALTER TABLE "availability"
  ADD CONSTRAINT "availability_no_overlap"
  EXCLUDE USING gist ("room_id" WITH =, "during" WITH &&);--> statement-breakpoint
ALTER TABLE "availability"
  ADD CONSTRAINT "availability_not_empty" CHECK (NOT isempty("during"));
