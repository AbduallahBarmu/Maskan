ALTER TYPE "public"."audit_action" ADD VALUE 'deletedListing' BEFORE 'approvedEvent';--> statement-breakpoint
ALTER TYPE "public"."cancelled_by" ADD VALUE 'maskan';--> statement-breakpoint
ALTER TYPE "public"."notice_kind" ADD VALUE 'listingDeleted';--> statement-breakpoint
ALTER TYPE "public"."notice_kind" ADD VALUE 'stayCancelled';--> statement-breakpoint
ALTER TYPE "public"."notice_kind" ADD VALUE 'requestCancelled';--> statement-breakpoint
ALTER TYPE "public"."notice_subject" ADD VALUE 'stay';--> statement-breakpoint
ALTER TYPE "public"."request_status" ADD VALUE 'cancelledByMaskan';