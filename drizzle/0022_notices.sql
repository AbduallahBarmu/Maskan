CREATE TYPE "public"."notice_kind" AS ENUM('warning', 'message', 'hold', 'reopened', 'appealKept', 'appealUpheld', 'reportActed', 'reportNoRule', 'takenDown', 'restored', 'linkOnly');--> statement-breakpoint
CREATE TYPE "public"."notice_subject" AS ENUM('plan', 'event', 'listing', 'report');--> statement-breakpoint
CREATE TABLE "notices" (
	"n" bigserial NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"member_id" text NOT NULL,
	"kind" "notice_kind" NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"by" text NOT NULL,
	"text" text,
	"title" text,
	"subject_kind" "notice_subject",
	"subject_id" text,
	"until" timestamp with time zone,
	"report_id" text,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_member_id_users_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_report_id_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notices_member" ON "notices" USING btree ("member_id","at");--> statement-breakpoint
CREATE INDEX "notices_report" ON "notices" USING btree ("report_id");