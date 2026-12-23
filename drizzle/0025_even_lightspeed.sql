ALTER TYPE "public"."audit_action" ADD VALUE 'signedIn' BEFORE 'expiredRequest';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'openedRecord' BEFORE 'expiredRequest';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'staffAdded' BEFORE 'expiredRequest';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'staffChanged' BEFORE 'expiredRequest';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'staffRemoved' BEFORE 'expiredRequest';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'permissionsChanged' BEFORE 'expiredRequest';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'auditExported' BEFORE 'expiredRequest';--> statement-breakpoint
ALTER TYPE "public"."staff_role" ADD VALUE 'owner';--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"role" text NOT NULL,
	"permission" text NOT NULL,
	"allowed" boolean NOT NULL,
	CONSTRAINT "role_permissions_role_permission_pk" PRIMARY KEY("role","permission")
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "link_kind" text;--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "link_id" text;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "left_at" timestamp with time zone;