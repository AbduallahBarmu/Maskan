ALTER TYPE "public"."audit_action" ADD VALUE 'expiredRequest';--> statement-breakpoint
ALTER TYPE "public"."audit_action" ADD VALUE 'remindedArrival';--> statement-breakpoint
ALTER TABLE "messages" ALTER COLUMN "sender_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "stays" ADD COLUMN "reminded_at" timestamp with time zone;