"use client";

import { useState } from "react";
import { useOpticChat } from "@/hooks/useOpticChat";
import OpticStartDialog from "./OpticStartDialog";
import ChatPanel from "./ChatPanel";
import PlanPanel from "./PlanPanel";

interface OpticStudioProps {
  initialCampaignId?: string;
}

export default function OpticStudio({ initialCampaignId }: OpticStudioProps) {
  const {
    messages,
    plan,
    conversation,
    isLoading,
    error,
    sendMessage,
    startSession,
    loadConversation,
    messagesEndRef,
  } = useOpticChat();

  const [showStart, setShowStart] = useState(!conversation);

  const handleStart = async (data: {
    campaign_id: string;
    caption_text: string;
    niche_style?: string;
    custom_style_prompt?: string;
  }) => {
    await startSession(data);
    setShowStart(false);
  };

  const handleResume = async (conversationId: string) => {
    await loadConversation(conversationId);
    setShowStart(false);
  };

  if (showStart && !conversation) {
    return (
      <div className="flex items-center justify-center h-full">
        <OpticStartDialog
          initialCampaignId={initialCampaignId}
          onStart={handleStart}
          onResume={handleResume}
          isLoading={isLoading}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden">
      <PlanPanel
        plan={plan}
        currentSegmentIndex={conversation?.current_segment_index ?? null}
      />
      <ChatPanel
        messages={messages}
        isLoading={isLoading}
        error={error}
        onSendMessage={sendMessage}
        messagesEndRef={messagesEndRef}
        plan={plan}
      />
    </div>
  );
}
