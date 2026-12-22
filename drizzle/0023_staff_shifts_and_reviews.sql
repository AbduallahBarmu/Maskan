ALTER TYPE "public"."audit_action" ADD VALUE 'reviewRemoved' BEFORE 'rules';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'reviewKept' BEFORE 'rules';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'reviewRestored' BEFORE 'rules';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'shiftAdded' BEFORE 'rules';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'shiftRemoved' BEFORE 'rules';--> statement-breakpoint
ALTER TYPE "public"."case_event_kind" ADD VALUE 'released' BEFORE 'openedChat';--> statement-breakpoint
ALTER TYPE "public"."notice_kind" ADD VALUE 'reviewRemoved';--> statement-breakpoint
ALTER TYPE "public"."notice_kind" ADD VALUE 'reviewRestored';--> statement-breakpoint
CREATE TABLE "staff_shifts" (
	"id" text PRIMARY KEY NOT NULL,
	"staff_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"added_by" text NOT NULL,
	CONSTRAINT "staff_shifts_order" CHECK ("staff_shifts"."ends_at" > "staff_shifts"."starts_at")
);
--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "removed_by" text;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "removed_reason" text;--> statement-breakpoint
ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_shifts_staff" ON "staff_shifts" USING btree ("staff_id","ends_at");