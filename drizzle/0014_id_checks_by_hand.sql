ALTER TYPE "public"."id_check_reason" ADD VALUE 'person';--> statement-breakpoint
ALTER TABLE "id_checks" ALTER COLUMN "country" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "id_checks" ALTER COLUMN "document" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "id_checks" ALTER COLUMN "face_match" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "id_checks" ALTER COLUMN "liveness" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "id_checks" ALTER COLUMN "document_real" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "id_checks" ALTER COLUMN "expires" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "id_checks" ALTER COLUMN "name_matches" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "id_checks" ALTER COLUMN "age" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "id_checks" ADD COLUMN "appeal" text;--> statement-breakpoint
ALTER TABLE "id_checks" ADD COLUMN "first_decided_by" text;--> statement-breakpoint
ALTER TABLE "id_checks" ADD COLUMN "photos_removed_at" timestamp with time zone;