-- Sai Seva Ambulance: Strict DB-level 20 KM Service Area Restriction + Push Subscriptions
-- Run in Supabase SQL Editor (Project: bqnuiqqyprvrrwedrnts) or via `supabase db push`.

-- 1. Optional exact coordinates on customer_bookings for DB-level Haversine enforcement
ALTER TABLE public.customer_bookings
  ADD COLUMN IF NOT EXISTS pickup_lat double precision,
  ADD COLUMN IF NOT EXISTS pickup_lng double precision,
  ADD COLUMN IF NOT EXISTS drop_lat double precision,
  ADD COLUMN IF NOT EXISTS drop_lng double precision;

-- 2. Exact Haversine distance function (straight-line km)
CREATE OR REPLACE FUNCTION public.haversine_km(
  lat1 double precision,
  lng1 double precision,
  lat2 double precision,
  lng2 double precision
)
RETURNS double precision
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lat1 IS NULL OR lng1 IS NULL OR lat2 IS NULL OR lng2 IS NULL THEN NULL
    ELSE ROUND((
      6371 * 2 * ASIN(SQRT(
        POWER(SIN(RADIANS(lat2 - lat1) / 2), 2) +
        COS(RADIANS(lat1)) * COS(RADIANS(lat2)) *
        POWER(SIN(RADIANS(lng2 - lng1) / 2), 2)
      ))
    )::numeric, 2)::double precision
  END;
$$;

-- 3. BEFORE INSERT trigger enforcing BOTH Pickup & Drop inside Admin-selected city radius (default 20 KM)
CREATE OR REPLACE FUNCTION public.enforce_service_area_20km()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  cfg_raw text;
  cfg jsonb;
  strict_on boolean := false;
  loc jsonb;
  c_lat double precision;
  c_lng double precision;
  c_rad double precision;
  p_dist double precision;
  d_dist double precision;
  matched boolean := false;
  has_center boolean := false;
BEGIN
  -- Enforce only on new ambulance dispatch orders
  IF COALESCE(NEW.kind, 'Ambulance') NOT IN ('Ambulance', 'Hospital Ambulance') THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.stage, '') NOT IN ('searching', '') AND COALESCE(NEW.status, '') NOT IN ('Pending', 'Booked', 'Pending Fare Offer') THEN
    RETURN NEW;
  END IF;

  SELECT value INTO cfg_raw
  FROM public.admin_settings
  WHERE key = 'admin_panel_config'
  LIMIT 1;

  IF cfg_raw IS NULL OR cfg_raw = '' THEN
    RETURN NEW;
  END IF;

  cfg := cfg_raw::jsonb;
  strict_on := COALESCE((cfg->>'strictAreaOrderFilter')::boolean, false);
  IF NOT strict_on THEN
    RETURN NEW;
  END IF;

  -- If coordinates were not supplied, block strict orders safely
  IF NEW.pickup_lat IS NULL OR NEW.pickup_lng IS NULL OR NEW.drop_lat IS NULL OR NEW.drop_lng IS NULL THEN
    RAISE EXCEPTION 'ORDER NOT SERVICE AVAILABLE';
  END IF;

  FOR loc IN SELECT * FROM jsonb_array_elements(COALESCE(cfg->'serviceLocations', '[]'::jsonb))
  LOOP
    IF COALESCE(loc->>'status', 'Active') <> 'Active' THEN
      CONTINUE;
    END IF;
    IF LOWER(COALESCE(loc->>'name', '')) LIKE '%all regions%' THEN
      CONTINUE;
    END IF;
    c_lat := NULLIF(loc->>'lat', '')::double precision;
    c_lng := NULLIF(loc->>'lng', '')::double precision;
    c_rad := GREATEST(1, COALESCE(NULLIF(loc->>'radiusKm', '')::double precision, 20));
    IF c_lat IS NULL OR c_lng IS NULL THEN
      CONTINUE;
    END IF;
    has_center := true;
    p_dist := public.haversine_km(c_lat, c_lng, NEW.pickup_lat, NEW.pickup_lng);
    d_dist := public.haversine_km(c_lat, c_lng, NEW.drop_lat, NEW.drop_lng);
    IF p_dist IS NOT NULL AND d_dist IS NOT NULL AND p_dist <= c_rad AND d_dist <= c_rad THEN
      matched := true;
      EXIT;
    END IF;
  END LOOP;

  IF has_center AND NOT matched THEN
    RAISE EXCEPTION 'ORDER NOT SERVICE AVAILABLE';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_service_area_20km ON public.customer_bookings;
CREATE TRIGGER trg_enforce_service_area_20km
  BEFORE INSERT ON public.customer_bookings
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_service_area_20km();

-- 4. Push Subscriptions table (Web Push VAPID + Android/iOS FCM tokens)
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role text NOT NULL CHECK (role IN ('driver', 'customer', 'hospital')),
  user_id text NOT NULL,
  auth_user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('web_push', 'fcm_android', 'fcm_ios', 'fcm_web')),
  token_or_endpoint text NOT NULL,
  subscription_json jsonb,
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role, user_id, token_or_endpoint)
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "push_sub_own_select" ON public.push_subscriptions;
CREATE POLICY "push_sub_own_select" ON public.push_subscriptions
  FOR SELECT TO authenticated
  USING (auth_user_id = auth.uid());

DROP POLICY IF EXISTS "push_sub_own_upsert" ON public.push_subscriptions;
CREATE POLICY "push_sub_own_upsert" ON public.push_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (auth_user_id = auth.uid());

DROP POLICY IF EXISTS "push_sub_own_update" ON public.push_subscriptions;
CREATE POLICY "push_sub_own_update" ON public.push_subscriptions
  FOR UPDATE TO authenticated
  USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_role_active
  ON public.push_subscriptions (role, is_active);
