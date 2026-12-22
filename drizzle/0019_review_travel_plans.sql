CREATE TYPE "public"."plan_state" AS ENUM('underReview', 'rejected', 'live');--> statement-breakpoint
ALTER TYPE "public"."appeal_about" ADD VALUE 'plan';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'approvedPlan' BEFORE 'tier';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'rejectedPlan' BEFORE 'tier';--> statement-breakpoint
ALTER TABLE "travel_plans" ADD COLUMN "state" "plan_state" DEFAULT 'underReview' NOT NULL;--> statement-breakpoint
-- Plans posted before moderators reviewed them stay live.
UPDATE "travel_plans" SET "state" = 'live';--> statement-breakpoint
ALTER TABLE "travel_plans" ADD COLUMN "rejection_reason" text;--> statement-breakpoint
ALTER TABLE "travel_plans" ADD COLUMN "rejected_by" text;--> statement-breakpoint
ALTER TABLE "travel_plans" ADD CONSTRAINT "travel_plans_rejected_by_users_id_fk" FOREIGN KEY ("rejected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;