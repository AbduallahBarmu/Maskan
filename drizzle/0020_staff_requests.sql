CREATE TYPE "public"."staff_request_kind" AS ENUM('longHold', 'ban', 'case');--> statement-breakpoint
CREATE TYPE "public"."staff_request_status" AS ENUM('waiting', 'approved', 'refused');--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'answeredRequest' BEFORE 'approvedId';--> statement-breakpoint
ALTER TYPE "public"."case_event_kind" ADD VALUE 'answered' BEFORE 'messaged';--> statement-breakpoint
ALTER TYPE "public"."case_event_kind" ADD VALUE 'liftedHold' BEFORE 'messaged';--> statement-breakpoint
CREATE TABLE "blocked_contacts" (
	"hash" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" "staff_request_kind" NOT NULL,
	"member_id" text,
	"report_id" text,
	"reason" text,
	"note" text NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"status" "staff_request_status" DEFAULT 'waiting' NOT NULL,
	"answered_by" text,
	"answered_at" timestamp with time zone,
	"answer" text
);
--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_requests" ADD CONSTRAINT "staff_requests_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "staff_requests_status" ON "staff_requests" USING btree ("status","at");