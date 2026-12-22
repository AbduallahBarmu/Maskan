ALTER TYPE "public"."audit_action" ADD VALUE 'planRestored' BEFORE 'rules';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'eventTakenDown' BEFORE 'rules';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'eventKept' BEFORE 'rules';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'eventRestored' BEFORE 'rules';--> statement-breakpoint
CREATE TABLE "taken_down_events" (
	"event_id" text PRIMARY KEY NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"reason" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "taken_down_plans" ADD COLUMN "reason" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "taken_down_events" ADD CONSTRAINT "taken_down_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;