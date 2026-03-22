-- Optic conversation persistence for the AI agent chat interface.
-- Run in Supabase SQL Editor.

-- Conversations track the state of an Optic agent session per clip_plan
CREATE TABLE optic_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  clip_plan_id UUID NOT NULL REFERENCES clip_plans(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed')),
  current_segment_index INT DEFAULT NULL,
  agent_context JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(clip_plan_id)
);

-- Messages store the full conversation history
CREATE TABLE optic_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES optic_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant','system','tool_result')),
  content TEXT NOT NULL,
  tool_calls JSONB DEFAULT NULL,
  attachments JSONB DEFAULT NULL,
  metadata JSONB DEFAULT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_optic_messages_conv ON optic_messages(conversation_id, created_at);
CREATE INDEX idx_optic_conversations_campaign ON optic_conversations(campaign_id);

-- Add component_code column to clip_plan_assets for storing generated Remotion TSX
ALTER TABLE clip_plan_assets ADD COLUMN IF NOT EXISTS component_code TEXT;
