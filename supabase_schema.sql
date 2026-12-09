-- Run this once in Supabase Dashboard -> SQL Editor
-- Project: https://icedyeuagmkgitkoznxr.supabase.co

CREATE TABLE IF NOT EXISTS public.households (
    id BIGINT PRIMARY KEY,
    household_code TEXT UNIQUE NOT NULL,
    door_no TEXT NOT NULL,
    street_name TEXT DEFAULT '',
    locality TEXT DEFAULT 'Bhimavaram Ward 24',
    ward_no TEXT DEFAULT '24',
    ration_card_no TEXT DEFAULT '',
    ration_card_type TEXT DEFAULT '',
    welfare_schemes JSONB DEFAULT '[]'::jsonb,
    notes TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.residents (
    id BIGINT PRIMARY KEY,
    household_id BIGINT REFERENCES public.households(id) ON DELETE SET NULL,
    full_name TEXT NOT NULL,
    telugu_name TEXT DEFAULT '',
    guardian_name TEXT DEFAULT '',
    search_key TEXT DEFAULT '',
    relation_to_head TEXT DEFAULT 'Self',
    age INTEGER,
    gender TEXT DEFAULT '',
    dob TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    aadhaar_last4 TEXT DEFAULT '',
    aadhaar_number TEXT DEFAULT '',
    aadhaar_front_url TEXT DEFAULT '',
    aadhaar_back_url TEXT DEFAULT '',
    epic_id TEXT DEFAULT '',
    booth_no TEXT DEFAULT '',
    serial_no TEXT DEFAULT '',
    polling_station TEXT DEFAULT '',
    occupation TEXT DEFAULT '',
    welfare_schemes JSONB DEFAULT '[]'::jsonb,
    door_no TEXT DEFAULT '',
    street_name TEXT DEFAULT '',
    ward_no TEXT DEFAULT '24',
    photo_path TEXT DEFAULT '',
    photo_url TEXT DEFAULT '',
    face_embedding TEXT DEFAULT '',
    face_enrolled BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_residents_epic_id ON public.residents(epic_id);
CREATE INDEX IF NOT EXISTS idx_residents_door_no ON public.residents(door_no);
CREATE INDEX IF NOT EXISTS idx_residents_search_key ON public.residents(search_key);

CREATE TABLE IF NOT EXISTS public.scan_logs (
    id BIGINT PRIMARY KEY,
    scanned_at TIMESTAMPTZ DEFAULT NOW(),
    matched_resident_id BIGINT REFERENCES public.residents(id) ON DELETE SET NULL,
    confidence DOUBLE PRECISION DEFAULT 0.0,
    scan_type TEXT DEFAULT 'webcam',
    status TEXT DEFAULT 'no_match'
);

-- Storage buckets for citizen photos and source PDFs
INSERT INTO storage.buckets (id, name, public)
VALUES ('ward24-photos', 'ward24-photos', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('ward24-pdfs', 'ward24-pdfs', false)
ON CONFLICT (id) DO NOTHING;

-- Allow public read on citizen photos bucket
DROP POLICY IF EXISTS "Public read ward24-photos" ON storage.objects;
CREATE POLICY "Public read ward24-photos"
ON storage.objects FOR SELECT
USING (bucket_id = 'ward24-photos');

