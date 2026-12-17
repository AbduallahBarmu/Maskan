CREATE TYPE "public"."appeal_about" AS ENUM('onHold', 'banned', 'listing', 'event');--> statement-breakpoint
CREATE TYPE "public"."appeal_decision" AS ENUM('lift', 'warning', 'keep');--> statement-breakpoint
CREATE TYPE "public"."report_category" AS ENUM('safety', 'suspectedMan', 'harassment', 'fraud', 'rules', 'spam', 'other');--> statement-breakpoint
CREATE TYPE "public"."report_outcome" AS ENUM('actionTaken', 'noRuleBroken');--> statement-breakpoint
CREATE TYPE "public"."report_status" AS ENUM('open', 'investigating', 'resolved', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."review_subject" AS ENUM('stay', 'plan', 'event');--> statement-breakpoint
CREATE SEQUENCE "public"."report_numbers" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "appeals" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" text NOT NULL,
	"about" "appeal_about" NOT NULL,
	"subject_id" text,
	"text" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"decision" "appeal_decision",
	"decided_by" text,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" text PRIMARY KEY NOT NULL,
	"reference" text NOT NULL,
	"reporter_id" text NOT NULL,
	"target" jsonb NOT NULL,
	"subject_id" text,
	"category" "report_category" NOT NULL,
	"details" text NOT NULL,
	"pictures" text[],
	"urgent" boolean NOT NULL,
	"status" "report_status" NOT NULL,
	"outcome" "report_outcome",
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "reports_reference_unique" UNIQUE("reference")
);
--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_kind" "review_subject" NOT NULL,
	"subject_id" text NOT NULL,
	"author_id" text NOT NULL,
	"about_id" text NOT NULL,
	"rating" integer NOT NULL,
	"again" boolean,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"edited_at" timestamp with time zone,
	"reply_text" text,
	"reply_at" timestamp with time zone,
	"deleted" boolean DEFAULT false NOT NULL,
	"removed" boolean DEFAULT false NOT NULL,
	CONSTRAINT "reviews_rating" CHECK ("reviews"."rating" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_subject_id_users_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_about_id_users_id_fk" FOREIGN KEY ("about_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appeals_member" ON "appeals" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "reports_status" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "reports_reporter" ON "reports" USING btree ("reporter_id");--> statement-breakpoint
CREATE INDEX "reports_subject" ON "reports" USING btree ("subject_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_one_each" ON "reviews" USING btree ("subject_kind","subject_id","author_id","about_id");--> statement-breakpoint
CREATE INDEX "reviews_about" ON "reviews" USING btree ("about_id");--> statement-breakpoint
CREATE INDEX "reviews_author" ON "reviews" USING btree ("author_id");