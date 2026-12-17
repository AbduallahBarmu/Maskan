CREATE TYPE "public"."bathroom" AS ENUM('private', 'shared');--> statement-breakpoint
CREATE TYPE "public"."block_reason" AS ENUM('booked', 'hostBlocked');--> statement-breakpoint
CREATE TYPE "public"."cancellation" AS ENUM('flexible', 'moderate', 'strict');--> statement-breakpoint
CREATE TYPE "public"."cancelled_by" AS ENUM('guest', 'host');--> statement-breakpoint
CREATE TYPE "public"."currency" AS ENUM('USD', 'TRY', 'EUR');--> statement-breakpoint
CREATE TYPE "public"."decline_reason" AS ENUM('datesTaken', 'tooLong', 'notFit', 'safety');--> statement-breakpoint
CREATE TYPE "public"."home_type" AS ENUM('women-only', 'women-only-scheduled');--> statement-breakpoint
CREATE TYPE "public"."host_cancel_reason" AS ENUM('ill', 'unavailable', 'safety');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('draft', 'underReview', 'changesNeeded', 'rejected', 'live', 'paused', 'removed');--> statement-breakpoint
CREATE TYPE "public"."photo_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."price_period" AS ENUM('night', 'week', 'month');--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('requested', 'question', 'confirmed', 'completed', 'declined', 'expired', 'withdrawn', 'cancelledByGuest', 'cancelledByHost');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('traveler', 'host', 'organizer', 'moderator', 'admin');--> statement-breakpoint
CREATE TYPE "public"."standing" AS ENUM('active', 'onHold', 'banned');--> statement-breakpoint
CREATE TYPE "public"."tier" AS ENUM('pending', 'verified', 'trusted');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('pending', 'verified', 'rejected', 'needsReview');--> statement-breakpoint
CREATE TABLE "availability" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" text NOT NULL,
	"during" daterange NOT NULL,
	"reason" "block_reason" NOT NULL,
	"request_id" text
);
--> statement-breakpoint
CREATE TABLE "booking_requests" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reference" text NOT NULL,
	"guest_id" text NOT NULL,
	"listing_id" text NOT NULL,
	"room_id" text,
	"check_in" date NOT NULL,
	"check_out" date NOT NULL,
	"guests" integer DEFAULT 1 NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"status" "request_status" DEFAULT 'requested' NOT NULL,
	"instant" boolean DEFAULT false NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	"confirmed_at" timestamp with time zone,
	"clock_restarted" boolean DEFAULT false NOT NULL,
	"question_text" text,
	"question_asked_at" timestamp with time zone,
	"question_answer" text,
	"decline_reason" "decline_reason",
	"share_with_contacts" boolean DEFAULT false NOT NULL,
	CONSTRAINT "booking_requests_reference_unique" UNIQUE("reference"),
	CONSTRAINT "booking_requests_dates" CHECK ("booking_requests"."check_out" > "booking_requests"."check_in"),
	CONSTRAINT "booking_requests_guests" CHECK ("booking_requests"."guests" >= 1)
);
--> statement-breakpoint
CREATE TABLE "listing_features" (
	"listing_id" text NOT NULL,
	"feature" text NOT NULL,
	"value" text DEFAULT 'yes' NOT NULL,
	CONSTRAINT "listing_features_listing_id_feature_pk" PRIMARY KEY("listing_id","feature")
);
--> statement-breakpoint
CREATE TABLE "listing_locations" (
	"listing_id" text PRIMARY KEY NOT NULL,
	"address" text NOT NULL,
	"point" geometry(point, 4326),
	"public_point" geometry(point, 4326),
	"neighbourhood" text NOT NULL,
	"city" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listing_photos" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" text NOT NULL,
	"storage_key" text NOT NULL,
	"position" integer NOT NULL,
	"alt" text DEFAULT '' NOT NULL,
	"status" "photo_status" DEFAULT 'pending' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listings" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"host_id" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"room_summary" text DEFAULT '' NOT NULL,
	"home_type" "home_type",
	"who_lives_here" text DEFAULT '' NOT NULL,
	"quiet_hours" text DEFAULT '' NOT NULL,
	"guest_hours" text DEFAULT '' NOT NULL,
	"pets" boolean DEFAULT false NOT NULL,
	"cancellation" "cancellation" DEFAULT 'moderate' NOT NULL,
	"instant_book" boolean DEFAULT false NOT NULL,
	"trusted_guests_only" boolean DEFAULT false NOT NULL,
	"min_nights" integer DEFAULT 1 NOT NULL,
	"max_nights" integer DEFAULT 90 NOT NULL,
	"status" "listing_status" DEFAULT 'draft' NOT NULL,
	"fixes" text[],
	"rejection_reason" text,
	"decided_by" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listings_nights" CHECK ("listings"."min_nights" >= 1 and "listings"."max_nights" >= "listings"."min_nights")
);
--> statement-breakpoint
CREATE TABLE "prices" (
	"room_id" text PRIMARY KEY NOT NULL,
	"amount" numeric(10, 2),
	"currency" "currency" DEFAULT 'USD' NOT NULL,
	"period" "price_period" DEFAULT 'night' NOT NULL,
	CONSTRAINT "prices_positive" CHECK ("prices"."amount" is null or "prices"."amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"first_name" text NOT NULL,
	"bio" text DEFAULT '' NOT NULL,
	"languages" text[] DEFAULT '{}'::text[] NOT NULL,
	"city" text NOT NULL,
	"home_city" text,
	"photo_key" text,
	"prayer_food_needs" text,
	"hosting_note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" text NOT NULL,
	"name" text NOT NULL,
	"beds" integer DEFAULT 1 NOT NULL,
	"max_guests" integer DEFAULT 1 NOT NULL,
	"bathroom" "bathroom" DEFAULT 'shared' NOT NULL,
	CONSTRAINT "rooms_sizes" CHECK ("rooms"."beds" >= 1 and "rooms"."max_guests" >= 1)
);
--> statement-breakpoint
CREATE TABLE "stays" (
	"request_id" text PRIMARY KEY NOT NULL,
	"arrived_at" timestamp with time zone,
	"checked_out_at" timestamp with time zone,
	"cancelled_by" "cancelled_by",
	"host_cancel_reason" "host_cancel_reason",
	"cancelled_at" timestamp with time zone,
	"guest_agreed_terms_at" timestamp with time zone,
	"host_agreed_terms_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_roles" (
	"user_id" text NOT NULL,
	"role" "role" NOT NULL,
	CONSTRAINT "user_roles_user_id_role_pk" PRIMARY KEY("user_id","role")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" "citext",
	"phone" text,
	"locale" text DEFAULT 'en' NOT NULL,
	"standing" "standing" DEFAULT 'active' NOT NULL,
	"tier" "tier" DEFAULT 'pending' NOT NULL,
	"tier_since" timestamp with time zone,
	"tier_granted_by" text,
	"birth_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_phone_unique" UNIQUE("phone"),
	CONSTRAINT "users_contact" CHECK ("users"."email" is not null or "users"."phone" is not null)
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"vendor" text NOT NULL,
	"vendor_ref" text,
	"status" "verification_status" DEFAULT 'pending' NOT NULL,
	"reason" text,
	"decided_at" timestamp with time zone,
	"decided_by" text,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "availability" ADD CONSTRAINT "availability_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability" ADD CONSTRAINT "availability_request_id_booking_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."booking_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_guest_id_users_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_requests" ADD CONSTRAINT "booking_requests_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_features" ADD CONSTRAINT "listing_features_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_locations" ADD CONSTRAINT "listing_locations_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_photos" ADD CONSTRAINT "listing_photos_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_host_id_users_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prices" ADD CONSTRAINT "prices_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_listing_id_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stays" ADD CONSTRAINT "stays_request_id_booking_requests_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."booking_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "availability_room" ON "availability" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "booking_requests_guest" ON "booking_requests" USING btree ("guest_id");--> statement-breakpoint
CREATE INDEX "booking_requests_listing" ON "booking_requests" USING btree ("listing_id","status");--> statement-breakpoint
CREATE INDEX "listing_locations_city" ON "listing_locations" USING btree ("city");--> statement-breakpoint
CREATE INDEX "listing_locations_public_point" ON "listing_locations" USING gist ("public_point");--> statement-breakpoint
CREATE UNIQUE INDEX "listing_photos_order" ON "listing_photos" USING btree ("listing_id","position");--> statement-breakpoint
CREATE INDEX "listings_host" ON "listings" USING btree ("host_id");--> statement-breakpoint
CREATE INDEX "listings_status" ON "listings" USING btree ("status");--> statement-breakpoint
CREATE INDEX "rooms_listing" ON "rooms" USING btree ("listing_id");--> statement-breakpoint
CREATE INDEX "verifications_user" ON "verifications" USING btree ("user_id","created_at");