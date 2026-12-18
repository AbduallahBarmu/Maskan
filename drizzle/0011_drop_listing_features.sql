-- 0010 copied every listing fact to its typed home. Drop the old table only if nothing in
-- it is missing from there; otherwise stop and name what is missing.
DO $$
DECLARE
  missing text;
BEGIN
  SELECT string_agg(format('%s: %s = %L', f.listing_id, f.feature, f.value), '; ') INTO missing
    FROM listing_features f
    JOIN listings l ON l.id = f.listing_id
   WHERE NOT CASE f.feature
     WHEN 'masjidMinutes' THEN l.masjid_minutes IS NOT DISTINCT FROM trim(f.value)::smallint
     WHEN 'transportMinutes' THEN l.transport_minutes IS NOT DISTINCT FROM trim(f.value)::smallint
     ELSE EXISTS (SELECT 1 FROM listing_amenities a
                   WHERE a.listing_id = f.listing_id AND a.amenity::text = f.feature)
   END;
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Not dropping listing_features: these were not copied: %', missing;
  END IF;
END
$$;--> statement-breakpoint
DROP TABLE "listing_features";
