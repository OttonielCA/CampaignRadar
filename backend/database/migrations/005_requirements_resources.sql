-- Add requirements and resources_json columns to campaigns_clipping
ALTER TABLE campaigns_clipping
  ADD COLUMN IF NOT EXISTS requirements jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS resources_json jsonb DEFAULT '[]'::jsonb;

-- Mirror to history table
ALTER TABLE campaigns_clipping_history
  ADD COLUMN IF NOT EXISTS requirements jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS resources_json jsonb DEFAULT '[]'::jsonb;

-- Add comments for clarity
COMMENT ON COLUMN campaigns_clipping.requirements IS 'Array of {text, platform, is_mandatory} requirement objects from campaign page';
COMMENT ON COLUMN campaigns_clipping.resources_json IS 'Array of {label, url, platform} resource objects (richer than resource_links which is URL-only)';
