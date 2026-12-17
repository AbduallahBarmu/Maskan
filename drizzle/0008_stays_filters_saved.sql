CREATE TYPE "public"."stay_type" AS ENUM('private', 'shared', 'entire', 'suite');--> statement-breakpoint
CREATE TABLE "saved_listings" (
	"user_id" text NOT NULL,
	"listing_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "saved_listings_user_id_listing_id_pk" PRIMARY KEY("user_id","listing_id")
);
--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "stay_type" "stay_type";--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "wears_hijab" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "saved_listings" ADD CONSTRAINT "saved_listings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_listings" ADD CONSTRAINT "saved_listings_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "saved_listings_user" ON "saved_listings" USING btree ("user_id");--> statement-breakpoint
-- Published listings take their stay type from the host's room-type answer.
UPDATE "listings" SET "stay_type" = ("draft"->>'roomType')::"stay_type" WHERE "published_at" IS NOT NULL AND "draft"->>'roomType' IN ('private', 'shared', 'entire', 'suite');
