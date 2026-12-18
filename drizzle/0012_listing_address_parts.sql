ALTER TABLE "listing_locations" ADD COLUMN "street" text;--> statement-breakpoint
ALTER TABLE "listing_locations" ADD COLUMN "country" text;--> statement-breakpoint
-- Existing rows: the country from the city (src/lib/places.ts), and the street from the
-- one-line address when it ends with the neighbourhood and city. Others stay empty.
UPDATE "listing_locations" SET "country" = CASE "city"
  WHEN 'Istanbul' THEN 'Türkiye'
  WHEN 'Cairo' THEN 'Egypt'
  WHEN 'Makkah' THEN 'Saudi Arabia'
  WHEN 'London' THEN 'United Kingdom'
END;--> statement-breakpoint
UPDATE "listing_locations"
   SET "street" = left("address", length("address") - length(', ' || "neighbourhood" || ', ' || "city"))
 WHERE right("address", length(', ' || "neighbourhood" || ', ' || "city")) = ', ' || "neighbourhood" || ', ' || "city"
   AND length("address") > length(', ' || "neighbourhood" || ', ' || "city");
