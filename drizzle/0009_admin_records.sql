CREATE TYPE "public"."decision_kind" AS ENUM('hold', 'ban');--> statement-breakpoint
CREATE TYPE "public"."dispute_outcome" AS ENUM('noRuleBroken', 'hostBroke', 'guestBroke');--> statement-breakpoint
CREATE TYPE "public"."dispute_status" AS ENUM('open', 'decided');--> statement-breakpoint
CREATE TYPE "public"."id_check_reason" AS ENUM('faceMatch', 'unreadable', 'nameDiffers', 'expired');--> statement-breakpoint
CREATE TYPE "public"."id_check_status" AS ENUM('waiting', 'approved', 'rejected', 'newSelfie');--> statement-breakpoint
CREATE TYPE "public"."id_document" AS ENUM('passport', 'idCard');--> statement-breakpoint
CREATE TYPE "public"."id_look_kind" AS ENUM('id', 'selfie');--> statement-breakpoint
CREATE TYPE "public"."id_reject_reason" AS ENUM('face', 'unreadable', 'expired', 'man', 'other');--> statement-breakpoint
CREATE TYPE "public"."staff_role" AS ENUM('moderator', 'supervisor');--> statement-breakpoint
CREATE TABLE "account_decisions" (
	"member_id" text NOT NULL,
	"kind" "decision_kind" NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"until" timestamp with time zone,
	"message" text,
	"hide_content" boolean DEFAULT false NOT NULL,
	"block_identity" boolean DEFAULT false NOT NULL,
	"case_ref" text,
	CONSTRAINT "account_decisions_member_id_kind_pk" PRIMARY KEY("member_id","kind")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"staff_id" text NOT NULL,
	"action" text NOT NULL,
	"about" text NOT NULL,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "case_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"report_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"kind" text NOT NULL,
	"by" text,
	"detail" text
);
--> statement-breakpoint
CREATE TABLE "chat_reads" (
	"staff_id" text NOT NULL,
	"thread_id" text NOT NULL,
	"until" timestamp with time zone NOT NULL,
	CONSTRAINT "chat_reads_staff_id_thread_id_pk" PRIMARY KEY("staff_id","thread_id")
);
--> statement-breakpoint
CREATE TABLE "cleared_flags" (
	"message_id" text PRIMARY KEY NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "disputes" (
	"id" text PRIMARY KEY NOT NULL,
	"stay_id" text NOT NULL,
	"opened_by" text NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	"guest_says" text NOT NULL,
	"host_says" text NOT NULL,
	"status" "dispute_status" DEFAULT 'open' NOT NULL,
	"outcome" "dispute_outcome",
	"incident" boolean,
	"recheck_listing" boolean,
	"message" text,
	"decided_by" text
);
--> statement-breakpoint
CREATE TABLE "id_checks" (
	"id" text PRIMARY KEY NOT NULL,
	"member_id" text NOT NULL,
	"country" text NOT NULL,
	"document" "id_document" NOT NULL,
	"reason" "id_check_reason" NOT NULL,
	"submitted_at" timestamp with time zone NOT NULL,
	"face_match" integer NOT NULL,
	"liveness" boolean NOT NULL,
	"document_real" boolean NOT NULL,
	"expires" date NOT NULL,
	"name_matches" boolean NOT NULL,
	"age" integer NOT NULL,
	"status" "id_check_status" DEFAULT 'waiting' NOT NULL,
	"rejections" integer DEFAULT 0 NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"reject_reason" "id_reject_reason",
	"message" text,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "id_looks" (
	"staff_id" text NOT NULL,
	"check_id" text NOT NULL,
	"what" "id_look_kind" NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "id_looks_staff_id_check_id_what_pk" PRIMARY KEY("staff_id","check_id","what")
);
--> statement-breakpoint
CREATE TABLE "moderation_rules" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"trigger_words" text[] DEFAULT '{}'::text[] NOT NULL,
	"review_above" double precision NOT NULL,
	"pause_above" double precision,
	CONSTRAINT "moderation_rules_one" CHECK ("moderation_rules"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "never_flag" (
	"phrase" text PRIMARY KEY NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"role" "staff_role" NOT NULL,
	"duty_until" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_notes" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"member_id" text NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"text" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "taken_down_plans" (
	"plan_id" text PRIMARY KEY NOT NULL,
	"by" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "warnings" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"member_id" text NOT NULL,
	"text" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "assigned_to" text;--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "incident" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "account_decisions" ADD CONSTRAINT "account_decisions_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_events" ADD CONSTRAINT "case_events_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_reads" ADD CONSTRAINT "chat_reads_thread_id_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cleared_flags" ADD CONSTRAINT "cleared_flags_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_stay_id_booking_requests_id_fk" FOREIGN KEY ("stay_id") REFERENCES "public"."booking_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "id_checks" ADD CONSTRAINT "id_checks_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "id_looks" ADD CONSTRAINT "id_looks_check_id_id_checks_id_fk" FOREIGN KEY ("check_id") REFERENCES "public"."id_checks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_notes" ADD CONSTRAINT "staff_notes_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taken_down_plans" ADD CONSTRAINT "taken_down_plans_plan_id_travel_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."travel_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "warnings" ADD CONSTRAINT "warnings_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_at" ON "audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "case_events_report" ON "case_events" USING btree ("report_id","id");--> statement-breakpoint
CREATE INDEX "disputes_stay" ON "disputes" USING btree ("stay_id");--> statement-breakpoint
CREATE INDEX "id_checks_status" ON "id_checks" USING btree ("status","submitted_at");--> statement-breakpoint
CREATE INDEX "staff_notes_member" ON "staff_notes" USING btree ("member_id","at");--> statement-breakpoint
CREATE INDEX "warnings_member" ON "warnings" USING btree ("member_id");--> statement-breakpoint
-- The audit log is append only: refuse any change or deletion, whoever asks.
CREATE FUNCTION "audit_log_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'The audit log is append only: % is not allowed', TG_OP;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "audit_log_no_change" BEFORE UPDATE OR DELETE ON "audit_log"
  FOR EACH ROW EXECUTE FUNCTION "audit_log_append_only"();
