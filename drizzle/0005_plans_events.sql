CREATE TYPE "public"."event_category" AS ENUM('walk', 'study', 'craft', 'social');--> statement-breakpoint
CREATE TYPE "public"."event_state" AS ENUM('underReview', 'rejected', 'live', 'cancelled', 'finished');--> statement-breakpoint
CREATE TYPE "public"."plan_member_status" AS ENUM('requested', 'accepted', 'declined', 'left', 'removed');--> statement-breakpoint
CREATE TYPE "public"."plan_purpose" AS ENUM('tourism', 'umrah', 'ziyarah', 'study', 'relocation', 'family', 'other');--> statement-breakpoint
CREATE TYPE "public"."plan_role" AS ENUM('member', 'cohost');--> statement-breakpoint
CREATE TYPE "public"."plan_visibility" AS ENUM('all', 'cities', 'link');--> statement-breakpoint
CREATE TYPE "public"."rsvp_status" AS ENUM('requested', 'going', 'waitlist', 'declined', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."transport" AS ENUM('flight', 'bus', 'train', 'car');--> statement-breakpoint
CREATE TABLE "event_records" (
	"member_id" text PRIMARY KEY NOT NULL,
	"no_shows" integer DEFAULT 0 NOT NULL,
	"held_before" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"city" text NOT NULL,
	"area" text NOT NULL,
	"meeting_point" text NOT NULL,
	"date" date NOT NULL,
	"start_time" text NOT NULL,
	"end_time" text,
	"languages" text[] NOT NULL,
	"category" "event_category" NOT NULL,
	"capacity" integer NOT NULL,
	"price" numeric(10, 2),
	"approval" boolean DEFAULT false NOT NULL,
	"state" "event_state" NOT NULL,
	"rejection_reason" text,
	"rejected_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_capacity" CHECK ("events"."capacity" >= 1)
);
--> statement-breakpoint
CREATE TABLE "plan_members" (
	"plan_id" text NOT NULL,
	"member_id" text NOT NULL,
	"status" "plan_member_status" NOT NULL,
	"role" "plan_role" DEFAULT 'member' NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"requested_at" timestamp with time zone NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "plan_members_plan_id_member_id_pk" PRIMARY KEY("plan_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "rsvps" (
	"event_id" text NOT NULL,
	"member_id" text NOT NULL,
	"status" "rsvp_status" NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"checked_in" boolean,
	"ask_still_coming" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "rsvps_event_id_member_id_pk" PRIMARY KEY("event_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "travel_plans" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"poster_id" text NOT NULL,
	"route" text[] NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"purpose" "plan_purpose" NOT NULL,
	"transport" "transport" NOT NULL,
	"companions" boolean NOT NULL,
	"meetups" boolean NOT NULL,
	"description" text NOT NULL,
	"visibility" "plan_visibility" NOT NULL,
	"places" integer NOT NULL,
	"cancelled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "travel_plans_dates" CHECK ("travel_plans"."end_date" >= "travel_plans"."start_date"),
	CONSTRAINT "travel_plans_places" CHECK ("travel_plans"."places" >= 1)
);
--> statement-breakpoint
ALTER TABLE "event_records" ADD CONSTRAINT "event_records_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_organizer_id_users_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_rejected_by_users_id_fk" FOREIGN KEY ("rejected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_members" ADD CONSTRAINT "plan_members_plan_id_travel_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."travel_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_members" ADD CONSTRAINT "plan_members_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rsvps" ADD CONSTRAINT "rsvps_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travel_plans" ADD CONSTRAINT "travel_plans_poster_id_users_id_fk" FOREIGN KEY ("poster_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_date" ON "events" USING btree ("date");--> statement-breakpoint
CREATE INDEX "events_organizer" ON "events" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "plan_members_member" ON "plan_members" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "rsvps_member" ON "rsvps" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "travel_plans_dates" ON "travel_plans" USING btree ("start_date");--> statement-breakpoint
CREATE INDEX "travel_plans_poster" ON "travel_plans" USING btree ("poster_id");