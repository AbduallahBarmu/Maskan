CREATE TYPE "public"."account_mode" AS ENUM('traveler', 'host', 'organizer');--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "mode" "account_mode";