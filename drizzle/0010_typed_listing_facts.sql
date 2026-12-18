CREATE TYPE "public"."amenity" AS ENUM('prayerSpace', 'halalKitchen', 'wifi', 'workspace', 'washer', 'noSmoking', 'noAlcohol', 'noPets', 'separateBed', 'femaleOnlyFloor', 'familyFriendly');--> statement-breakpoint
CREATE TYPE "public"."audit_action" AS ENUM('openedChat', 'lookedAtId', 'assigned', 'status', 'hold', 'liftHold', 'ban', 'reverseBan', 'warn', 'removedMessage', 'dismissed', 'resolved', 'incident', 'alertContacts', 'messaged', 'toSupervisor', 'approvedId', 'rejectedId', 'askedSelfie', 'approvedListing', 'askedChanges', 'rejectedListing', 'approvedEvent', 'rejectedEvent', 'tier', 'note', 'signOutAll', 'exportData', 'deletedAccount', 'clearedFlag', 'neverFlag', 'decidedDispute', 'decidedAppeal', 'planTakenDown', 'planPrivate', 'planKept', 'rules');--> statement-breakpoint
CREATE TYPE "public"."case_event_kind" AS ENUM('received', 'markedUrgent', 'assigned', 'openedChat', 'paused', 'status', 'hold', 'ban', 'warned', 'removedMessage', 'incident', 'alert', 'toSupervisor', 'messaged', 'toldReporter', 'dismissed', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('en');--> statement-breakpoint
-- Stop before changing anything if a stored value does not fit its new type. Nothing is
-- dropped or guessed: the error lists every value that needs a decision.
DO $$
DECLARE
  bad text;
BEGIN
  SELECT string_agg(problem, '; ') INTO bad FROM (
    SELECT format('listing_features %s: %s = %L', listing_id, feature, value) AS problem
      FROM listing_features
     WHERE NOT (
       (feature IN ('masjidMinutes', 'transportMinutes')
         AND value ~ '^\s*\d{1,3}\s*$' AND trim(value)::int BETWEEN 0 AND 120)
       OR (feature = ANY (enum_range(NULL::amenity)::text[]) AND value = 'yes')
     )
    UNION ALL
    SELECT DISTINCT 'audit_log.action = ' || quote_literal(action)
      FROM audit_log WHERE action <> ALL (enum_range(NULL::audit_action)::text[])
    UNION ALL
    SELECT DISTINCT 'case_events.kind = ' || quote_literal(kind)
      FROM case_events WHERE kind <> ALL (enum_range(NULL::case_event_kind)::text[])
    UNION ALL
    SELECT DISTINCT 'users.locale = ' || quote_literal(locale)
      FROM users WHERE locale <> ALL (enum_range(NULL::locale)::text[])
  ) problems;
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'Values that do not fit their new type, nothing was changed: %', bad;
  END IF;
END
$$;--> statement-breakpoint
CREATE TABLE "listing_amenities" (
	"listing_id" text NOT NULL,
	"amenity" "amenity" NOT NULL,
	CONSTRAINT "listing_amenities_listing_id_amenity_pk" PRIMARY KEY("listing_id","amenity")
);
--> statement-breakpoint
ALTER TABLE "audit_log" ALTER COLUMN "action" SET DATA TYPE "public"."audit_action" USING "action"::"public"."audit_action";--> statement-breakpoint
ALTER TABLE "case_events" ALTER COLUMN "kind" SET DATA TYPE "public"."case_event_kind" USING "kind"::"public"."case_event_kind";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "locale" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "locale" SET DATA TYPE "public"."locale" USING "locale"::"public"."locale";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "locale" SET DEFAULT 'en'::"public"."locale";--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "masjid_minutes" smallint;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "transport_minutes" smallint;--> statement-breakpoint
ALTER TABLE "listing_amenities" ADD CONSTRAINT "listing_amenities_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_amenities_amenity" ON "listing_amenities" USING btree ("amenity","listing_id");--> statement-breakpoint
CREATE INDEX "listings_live_masjid" ON "listings" USING btree ("masjid_minutes") WHERE "listings"."status" = 'live';--> statement-breakpoint
CREATE INDEX "listings_live_transport" ON "listings" USING btree ("transport_minutes") WHERE "listings"."status" = 'live';--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_masjid_minutes" CHECK ("listings"."masjid_minutes" between 0 and 120);--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_transport_minutes" CHECK ("listings"."transport_minutes" between 0 and 120);--> statement-breakpoint
-- Copy the facts across. listing_features stays until 0011, which checks nothing was missed.
UPDATE "listings" l SET "masjid_minutes" = trim(f.value)::smallint
  FROM "listing_features" f
 WHERE f.listing_id = l.id AND f.feature = 'masjidMinutes';--> statement-breakpoint
UPDATE "listings" l SET "transport_minutes" = trim(f.value)::smallint
  FROM "listing_features" f
 WHERE f.listing_id = l.id AND f.feature = 'transportMinutes';--> statement-breakpoint
INSERT INTO "listing_amenities" ("listing_id", "amenity")
SELECT listing_id, feature::"public"."amenity"
  FROM "listing_features"
 WHERE feature = ANY (enum_range(NULL::"public"."amenity")::text[]);
