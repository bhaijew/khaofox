-- Zeelema PostgreSQL Schema (100% Standard PostgreSQL, no vendor lock-in)
-- Run this once on your PostgreSQL database.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Areas / Cities (e.g., Sohawa, Gujar Khan)
CREATE TABLE IF NOT EXISTS areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(100) NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Restaurants (public listing + sponsor ad status)
CREATE TABLE IF NOT EXISTS restaurants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  area_id UUID NOT NULL REFERENCES areas(id) ON DELETE RESTRICT,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  delivery_time_mins SMALLINT NOT NULL DEFAULT 30 CHECK (delivery_time_mins > 0 AND delivery_time_mins <= 180),
  delivery_fee_pkr INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_pkr >= 0),
  min_order_pkr INTEGER NOT NULL DEFAULT 0 CHECK (min_order_pkr >= 0),
  is_open BOOLEAN NOT NULL DEFAULT TRUE,
  offer_text VARCHAR(120),
  logo_url TEXT,
  banner_url TEXT,
  rating NUMERIC(2, 1) NOT NULL DEFAULT 4.5 CHECK (rating >= 0 AND rating <= 5),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_sponsored BOOLEAN NOT NULL DEFAULT FALSE,
  sponsor_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restaurants_area_active
  ON restaurants (area_id, is_active);

CREATE INDEX IF NOT EXISTS idx_restaurants_sponsored
  ON restaurants (area_id, is_sponsored, sponsor_expires_at);

-- 3. Restaurant Panel Users (kept separate from public restaurant data for security)
CREATE TABLE IF NOT EXISTS restaurant_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'staff')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restaurant_users_restaurant_id
  ON restaurant_users (restaurant_id);

-- 4. Restaurant Categories & Menu Items
CREATE TABLE IF NOT EXISTS restaurant_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (restaurant_id, name)
);

CREATE TABLE IF NOT EXISTS menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name VARCHAR(150) NOT NULL,
  category VARCHAR(60) NOT NULL,
  price_pkr INTEGER NOT NULL CHECK (price_pkr >= 0),
  description VARCHAR(300),
  image_url TEXT,
  is_deal BOOLEAN NOT NULL DEFAULT FALSE,
  addons_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_restaurant_available
  ON menu_items (restaurant_id, is_available);

CREATE INDEX IF NOT EXISTS idx_areas_active_name
  ON areas (is_active, name);

CREATE INDEX IF NOT EXISTS idx_restaurants_active_sort
  ON restaurants (is_active, is_sponsored DESC, rating DESC, name ASC);

CREATE INDEX IF NOT EXISTS idx_menu_items_rest_avail_cat
  ON menu_items (restaurant_id, is_available, category, name);

-- 5. Orders (Cash on Delivery + Self-Delivery by restaurant)
CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  order_code VARCHAR(20) NOT NULL UNIQUE,
  customer_name VARCHAR(120) NOT NULL,
  customer_phone VARCHAR(30) NOT NULL,
  delivery_address VARCHAR(400) NOT NULL,
  notes VARCHAR(300),
  delivery_fee_pkr INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee_pkr >= 0),
  discount_pkr INTEGER NOT NULL DEFAULT 0 CHECK (discount_pkr >= 0),
  promo_code VARCHAR(32),
  total_pkr INTEGER NOT NULL CHECK (total_pkr >= 0),
  status VARCHAR(30) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'preparing', 'out_for_delivery', 'delivered', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_status_created
  ON orders (restaurant_id, status, created_at DESC);

-- 6. Order Items (stores price/name snapshot at order time)
CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES menu_items(id) ON DELETE SET NULL,
  item_name VARCHAR(150) NOT NULL,
  unit_price_pkr INTEGER NOT NULL CHECK (unit_price_pkr >= 0),
  quantity SMALLINT NOT NULL CHECK (quantity > 0 AND quantity <= 100)
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id
  ON order_items (order_id);

-- 6B. Promo / Coupon Codes
CREATE TABLE IF NOT EXISTS promo_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID REFERENCES restaurants(id) ON DELETE CASCADE,
  code VARCHAR(32) NOT NULL,
  discount_type VARCHAR(10) NOT NULL CHECK (discount_type IN ('flat', 'percent')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  min_order_pkr INTEGER NOT NULL DEFAULT 0 CHECK (min_order_pkr >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (restaurant_id, code)
);

-- 7. Monthly Subscription Requests (Rs. 1,500/month after free launch)
CREATE TABLE IF NOT EXISTS subscription_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  amount_pkr INTEGER NOT NULL DEFAULT 1500 CHECK (amount_pkr > 0),
  transaction_id VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscription_requests_restaurant
  ON subscription_requests (restaurant_id, created_at DESC);

-- 8. Location-Based Sponsor Ad / Promotion Requests
CREATE TABLE IF NOT EXISTS promotion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  package_key VARCHAR(20) NOT NULL CHECK (package_key IN ('3days', '6days')),
  days SMALLINT NOT NULL CHECK (days IN (3, 6)),
  amount_pkr INTEGER NOT NULL CHECK (amount_pkr > 0),
  transaction_id VARCHAR(80) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'expired', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_promotion_requests_restaurant
  ON promotion_requests (restaurant_id, created_at DESC);

-- 9. Customer Accounts
CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(30) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  default_address VARCHAR(400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id) ON DELETE SET NULL;

ALTER TABLE menu_items
  ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS full_address VARCHAR(400);

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS opening_time VARCHAR(5) NOT NULL DEFAULT '11:00';

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS closing_time VARCHAR(5) NOT NULL DEFAULT '01:00';

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS enforce_schedule BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS is_saved BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_created
  ON orders (restaurant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_restaurant_saved
  ON orders (restaurant_id, created_at DESC)
  WHERE is_saved = TRUE;

-- 10. Customer Reviews & Ratings
CREATE TABLE IF NOT EXISTS reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  customer_name VARCHAR(120) NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment VARCHAR(400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reviews_restaurant_created
  ON reviews (restaurant_id, created_at DESC);

-- 11. 4-Digit OTP Verifications (Email & WhatsApp)
CREATE TABLE IF NOT EXISTS otp_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel VARCHAR(20) NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  target VARCHAR(255) NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts SMALLINT NOT NULL DEFAULT 0,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_channel_target_created
  ON otp_verifications (channel, target, created_at DESC);

-- 12. Customer Blocking & Real-Time Presence / Live Site Visitors
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS is_blocked BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_customers_last_seen
  ON customers (last_seen_at DESC);

CREATE TABLE IF NOT EXISTS site_visitors (
  visitor_id VARCHAR(64) PRIMARY KEY,
  customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  current_path VARCHAR(200) NOT NULL DEFAULT '/',
  user_agent VARCHAR(200),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_visitors_last_seen
  ON site_visitors (last_seen_at DESC);

-- 13. Restaurant GPS Coordinates & Admin-Approved Deletion Requests
ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

CREATE TABLE IF NOT EXISTS deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  restaurant_id UUID NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  reason VARCHAR(400),
  status VARCHAR(20) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_deletion_requests_restaurant
  ON deletion_requests (restaurant_id, created_at DESC);

-- 14. Smart Delivery Rules, Packaging Fee, Delivery/Pickup Toggles, Busy Mode & Cancel Reason
ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS free_delivery_min_pkr INTEGER NOT NULL DEFAULT 0 CHECK (free_delivery_min_pkr >= 0),
  ADD COLUMN IF NOT EXISTS distance_pricing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS base_delivery_km NUMERIC(4,1) NOT NULL DEFAULT 3.0 CHECK (base_delivery_km >= 0),
  ADD COLUMN IF NOT EXISTS per_km_fee_pkr INTEGER NOT NULL DEFAULT 0 CHECK (per_km_fee_pkr >= 0),
  ADD COLUMN IF NOT EXISTS max_delivery_km NUMERIC(4,1) NOT NULL DEFAULT 0 CHECK (max_delivery_km >= 0),
  ADD COLUMN IF NOT EXISTS delivery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS pickup_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS packaging_fee_pkr INTEGER NOT NULL DEFAULT 0 CHECK (packaging_fee_pkr >= 0),
  ADD COLUMN IF NOT EXISTS busy_mode BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS busy_extra_mins SMALLINT NOT NULL DEFAULT 15 CHECK (busy_extra_mins >= 0 AND busy_extra_mins <= 90);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS packaging_fee_pkr INTEGER NOT NULL DEFAULT 0 CHECK (packaging_fee_pkr >= 0),
  ADD COLUMN IF NOT EXISTS distance_km NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS cancel_reason VARCHAR(200);

-- 15. Production Performance Indexes (Orders, Checkout, Auth, Promo, Menu, Admin)
CREATE INDEX IF NOT EXISTS idx_orders_customer_created
  ON orders (customer_id, created_at DESC)
  WHERE customer_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_upper_code
  ON orders (UPPER(order_code));

CREATE INDEX IF NOT EXISTS idx_orders_created_at_desc
  ON orders (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_order_items_menu_item_id
  ON order_items (menu_item_id)
  WHERE menu_item_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customers_lower_email
  ON customers (LOWER(email));

CREATE INDEX IF NOT EXISTS idx_customers_phone_last10
  ON customers (RIGHT(REGEXP_REPLACE(phone, '\D', '', 'g'), 10));

CREATE INDEX IF NOT EXISTS idx_customers_blocked_phone
  ON customers (RIGHT(REGEXP_REPLACE(phone, '\D', '', 'g'), 10))
  WHERE is_blocked = TRUE;

CREATE INDEX IF NOT EXISTS idx_restaurant_users_lower_email
  ON restaurant_users (LOWER(email));

CREATE INDEX IF NOT EXISTS idx_promo_codes_active_lookup
  ON promo_codes (code, restaurant_id)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_menu_items_active_sort
  ON menu_items (restaurant_id, is_deal DESC, category, name)
  WHERE is_available = TRUE;

CREATE INDEX IF NOT EXISTS idx_restaurants_active_slug
  ON restaurants (slug)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_deletion_requests_pending
  ON deletion_requests (status, created_at DESC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_subscription_requests_status
  ON subscription_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_promotion_requests_status
  ON promotion_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_otp_verified_lookup
  ON otp_verifications (channel, target, verified_at DESC)
  WHERE verified_at IS NOT NULL;

-- 16. Foodpanda Suite: Variants, Pre-Order, Saved Addresses, Referrals, Home Banners & Push Subscriptions
ALTER TABLE menu_items
  ADD COLUMN IF NOT EXISTS variants_config JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_orders_scheduled_for
  ON orders (restaurant_id, scheduled_for)
  WHERE scheduled_for IS NOT NULL;

CREATE TABLE IF NOT EXISTS customer_addresses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  label VARCHAR(40) NOT NULL DEFAULT 'Home',
  address VARCHAR(400) NOT NULL,
  area_slug VARCHAR(60),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer
  ON customer_addresses (customer_id, is_default DESC, created_at DESC);

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS referral_code VARCHAR(20),
  ADD COLUMN IF NOT EXISTS referred_by UUID REFERENCES customers(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_referral_code
  ON customers (referral_code)
  WHERE referral_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS referrals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  referee_id UUID NOT NULL UNIQUE REFERENCES customers(id) ON DELETE CASCADE,
  reward_pkr INTEGER NOT NULL DEFAULT 150 CHECK (reward_pkr > 0),
  referrer_coupon_code VARCHAR(32),
  referee_coupon_code VARCHAR(32),
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'rewarded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rewarded_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer
  ON referrals (referrer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS home_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(100) NOT NULL,
  subtitle VARCHAR(200),
  badge_text VARCHAR(40),
  cta_text VARCHAR(40) DEFAULT 'Order Now',
  cta_href VARCHAR(250) DEFAULT '#restaurants-list',
  bg_gradient VARCHAR(60) NOT NULL DEFAULT 'crimson',
  image_url TEXT,
  area_slug VARCHAR(60),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_home_banners_active_sort
  ON home_banners (is_active, sort_order ASC, created_at DESC);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code VARCHAR(20),
  customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
  customer_phone VARCHAR(30),
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_order_code
  ON push_subscriptions (UPPER(order_code))
  WHERE order_code IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_push_subs_phone
  ON push_subscriptions (RIGHT(REGEXP_REPLACE(customer_phone, '\D', '', 'g'), 10))
  WHERE customer_phone IS NOT NULL;

-- 17. Partner Review Replies & Super Admin-Gated EasyPaisa / JazzCash Online Payments
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS partner_reply VARCHAR(500),
  ADD COLUMN IF NOT EXISTS partner_replied_at TIMESTAMPTZ;

ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS online_payment_allowed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS online_payment_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS easypaisa_number VARCHAR(30),
  ADD COLUMN IF NOT EXISTS easypaisa_title VARCHAR(80),
  ADD COLUMN IF NOT EXISTS jazzcash_number VARCHAR(30),
  ADD COLUMN IF NOT EXISTS jazzcash_title VARCHAR(80);

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS payment_method VARCHAR(20) NOT NULL DEFAULT 'cod'
    CHECK (payment_method IN ('cod', 'easypaisa', 'jazzcash')),
  ADD COLUMN IF NOT EXISTS payment_tid VARCHAR(80),
  ADD COLUMN IF NOT EXISTS payment_proof_url TEXT;

-- 18. Customer-Linked Reviews & Two-Way Replies
ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_phone VARCHAR(30),
  ADD COLUMN IF NOT EXISTS customer_reply VARCHAR(400),
  ADD COLUMN IF NOT EXISTS customer_replied_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_reviews_customer_id
  ON reviews (customer_id, created_at DESC)
  WHERE customer_id IS NOT NULL;

-- 19. One-Time Password Setup for WhatsApp/Google Users (No Repeated OTP Needed)
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS has_custom_password BOOLEAN NOT NULL DEFAULT FALSE;

-- 20. Global Admin Site Settings (Referral Program Toggle, etc.)
CREATE TABLE IF NOT EXISTS site_settings (
  key VARCHAR(64) PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO site_settings (key, value)
VALUES ('referral_enabled', 'true'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 21. Security Hardening: Single-Use/Owner-Bound Coupons & One-Time OTP Consumption
ALTER TABLE promo_codes
  ADD COLUMN IF NOT EXISTS max_uses INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
  ADD COLUMN IF NOT EXISTS uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  ADD COLUMN IF NOT EXISTS owner_customer_id UUID REFERENCES customers(id) ON DELETE CASCADE;

ALTER TABLE otp_verifications
  ADD COLUMN IF NOT EXISTS consumed_at TIMESTAMPTZ;
