CREATE TYPE "public"."alert_kind" AS ENUM('stay', 'event');--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'missedArrival';--> statement-breakpoint
CREATE TABLE "alerts" (
	"user_id" text NOT NULL,
	"kind" "alert_kind" NOT NULL,
	"city" text DEFAULT '' NOT NULL,
	"known" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alerts_user_id_kind_city_pk" PRIMARY KEY("user_id","kind","city")
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;