-- ══════════════════════════════════════════════════════════════
-- CarMa — Supabase initial schema
-- ══════════════════════════════════════════════════════════════

-- ── Enums ──────────────────────────────────────────────────────
CREATE TYPE user_role     AS ENUM ('buyer', 'admin');
CREATE TYPE report_status AS ENUM ('active', 'disabled', 'pending');
CREATE TYPE repair_status AS ENUM ('pending', 'approved', 'rejected');

-- ── Profiles (extends auth.users) ─────────────────────────────
CREATE TABLE profiles (
  id             UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name      TEXT        NOT NULL,
  role           user_role   NOT NULL DEFAULT 'buyer',
  credit_balance NUMERIC(10,2) NOT NULL DEFAULT 0.00
);

-- Auto-create profile row after Supabase creates the auth user
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'buyer'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── Vehicles ───────────────────────────────────────────────────
CREATE TABLE vehicles (
  id            SERIAL       PRIMARY KEY,
  license_plate VARCHAR(20)  NOT NULL UNIQUE,
  make          VARCHAR(100),
  model         VARCHAR(100),
  year          INTEGER
);

-- ── Inspection Reports ─────────────────────────────────────────
CREATE TABLE inspection_reports (
  id              SERIAL         PRIMARY KEY,
  vehicle_id      INTEGER        NOT NULL REFERENCES vehicles(id)  ON DELETE RESTRICT,
  uploader_id     UUID           NOT NULL REFERENCES profiles(id)  ON DELETE RESTRICT,
  inspection_date DATE           NOT NULL,
  findings        TEXT           NOT NULL,
  score           NUMERIC(5,2),
  base_price      NUMERIC(10,2)  NOT NULL,
  file_key        TEXT,
  status          report_status  NOT NULL DEFAULT 'active',
  created_at      TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reports_vehicle ON inspection_reports(vehicle_id);
CREATE INDEX idx_reports_status  ON inspection_reports(status);

-- ── Purchases ──────────────────────────────────────────────────
CREATE TABLE purchases (
  id              SERIAL        PRIMARY KEY,
  report_id       INTEGER       NOT NULL REFERENCES inspection_reports(id) ON DELETE RESTRICT,
  buyer_id        UUID          NOT NULL REFERENCES profiles(id)           ON DELETE RESTRICT,
  amount_paid     NUMERIC(10,2) NOT NULL,
  uploader_credit NUMERIC(10,2) NOT NULL,
  purchased_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- ── Repair Proofs ──────────────────────────────────────────────
CREATE TABLE repair_proofs (
  id            SERIAL        PRIMARY KEY,
  report_id     INTEGER       NOT NULL REFERENCES inspection_reports(id) ON DELETE CASCADE,
  submitter_id  UUID          NOT NULL REFERENCES profiles(id)           ON DELETE RESTRICT,
  owner_id_hash TEXT          NOT NULL,
  license_plate VARCHAR(20)   NOT NULL,
  file_key      TEXT          NOT NULL,
  description   TEXT,
  status        repair_status NOT NULL DEFAULT 'pending',
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  reviewed_at   TIMESTAMPTZ,
  reviewer_id   UUID          REFERENCES profiles(id) ON DELETE SET NULL
);

CREATE INDEX idx_repairs_report ON repair_proofs(report_id);
CREATE INDEX idx_repairs_status ON repair_proofs(status);

-- ══════════════════════════════════════════════════════════════
-- Helper functions
-- ══════════════════════════════════════════════════════════════

-- Called by edge functions to atomically credit an uploader
CREATE OR REPLACE FUNCTION increment_credit(user_id UUID, amount NUMERIC)
RETURNS VOID LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE profiles SET credit_balance = credit_balance + amount WHERE id = user_id;
$$;

-- Used by RLS policies to check admin role without re-querying every row
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin');
$$;

-- ══════════════════════════════════════════════════════════════
-- Row-Level Security
-- ══════════════════════════════════════════════════════════════

ALTER TABLE profiles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE inspection_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases         ENABLE ROW LEVEL SECURITY;
ALTER TABLE repair_proofs     ENABLE ROW LEVEL SECURITY;

-- profiles ─────────────────────────────────────────────────────
-- Anyone can read (needed to show uploader name, credit balance)
CREATE POLICY "profiles_select"
  ON profiles FOR SELECT USING (true);

-- Users update only their own profile
CREATE POLICY "profiles_update"
  ON profiles FOR UPDATE USING (auth.uid() = id);

-- vehicles ─────────────────────────────────────────────────────
CREATE POLICY "vehicles_select"
  ON vehicles FOR SELECT USING (true);

CREATE POLICY "vehicles_insert"
  ON vehicles FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- inspection_reports ───────────────────────────────────────────
-- Active reports visible to all; disabled/pending visible only to uploader or admin
CREATE POLICY "reports_select"
  ON inspection_reports FOR SELECT USING (
    status = 'active'
    OR auth.uid() = uploader_id
    OR is_admin()
  );

-- Only the authenticated uploader can insert their own report
CREATE POLICY "reports_insert"
  ON inspection_reports FOR INSERT WITH CHECK (
    auth.role() = 'authenticated' AND auth.uid() = uploader_id
  );

-- Uploader or admin can update (soft-delete or edit)
CREATE POLICY "reports_update"
  ON inspection_reports FOR UPDATE USING (
    auth.uid() = uploader_id OR is_admin()
  );

-- purchases ────────────────────────────────────────────────────
-- Buyer sees own purchases; admin sees all
CREATE POLICY "purchases_select"
  ON purchases FOR SELECT USING (
    auth.uid() = buyer_id OR is_admin()
  );

-- Inserts are done only from the purchase-report edge function (service role)

-- repair_proofs ────────────────────────────────────────────────
-- Any authenticated user can list repair proofs (for badge display)
CREATE POLICY "repairs_select"
  ON repair_proofs FOR SELECT USING (auth.role() = 'authenticated');

-- Authenticated user submits their own proof
CREATE POLICY "repairs_insert"
  ON repair_proofs FOR INSERT WITH CHECK (
    auth.role() = 'authenticated' AND auth.uid() = submitter_id
  );

-- Only admin can update (approve / reject)
CREATE POLICY "repairs_update"
  ON repair_proofs FOR UPDATE USING (is_admin());

-- ══════════════════════════════════════════════════════════════
-- Storage buckets
-- (Run these manually in Supabase Dashboard → Storage, or via API.
--  SQL cannot create storage buckets directly.)
-- ══════════════════════════════════════════════════════════════

-- INSERT INTO storage.buckets (id, name, public) VALUES ('reports', 'reports', false);
-- INSERT INTO storage.buckets (id, name, public) VALUES ('repair-proofs', 'repair-proofs', false);

-- Storage object policies (run AFTER creating the buckets above)
-- PDF upload: any authenticated user
CREATE POLICY "reports_storage_insert"
  ON storage.objects FOR INSERT WITH CHECK (
    bucket_id = 'reports' AND auth.role() = 'authenticated'
  );

CREATE POLICY "repair_proofs_storage_insert"
  ON storage.objects FOR INSERT WITH CHECK (
    bucket_id = 'repair-proofs' AND auth.role() = 'authenticated'
  );

-- PDF download: edge functions use service-role to generate signed URLs,
-- so no public SELECT policy is needed on the objects table.
