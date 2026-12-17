ALTER TABLE "booking_requests" ADD COLUMN "held_for_report_id" text;--> statement-breakpoint
ALTER TABLE "booking_requests" ADD COLUMN "held_left_ms" integer;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "draft" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "steps_done" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "available_from" date;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "presentation" jsonb;