-- Phase 3: Optic B-Roll Engine — clip_plans + clip_plan_assets
-- Run this in Supabase SQL Editor

-- clip_plans table
CREATE TABLE clip_plans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  campaign_id UUID REFERENCES campaigns_clipping(id) ON DELETE CASCADE,
  caption_text TEXT NOT NULL,
  has_timestamps BOOLEAN DEFAULT false,
  niche_style TEXT DEFAULT 'business_clean',
  style_prompt TEXT,
  image_model TEXT DEFAULT 'standard',
  optic_plan_json JSONB,
  generated_assets_json JSONB,
  production_plan_json JSONB,
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft','analyzing','reviewed','generating','complete','error')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- clip_plan_assets table
CREATE TABLE clip_plan_assets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  clip_plan_id UUID REFERENCES clip_plans(id) ON DELETE CASCADE NOT NULL,
  segment_id INTEGER NOT NULL,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('remotion','image')),
  start_time FLOAT,
  end_time FLOAT,
  duration_seconds FLOAT,
  file_path TEXT,
  download_url TEXT,
  generation_status TEXT DEFAULT 'pending' CHECK (generation_status IN ('pending','generating','complete','error')),
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_clip_plans_campaign ON clip_plans(campaign_id);
CREATE INDEX idx_clip_plan_assets_plan ON clip_plan_assets(clip_plan_id);
