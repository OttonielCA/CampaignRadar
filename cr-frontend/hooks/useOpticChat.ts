"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import type {
  OpticMessage,
  OpticPlan,
  OpticConversation,
  OpticToolResult,
} from "@/lib/types";
import {
  sendOpticMessage,
  startOpticSession,
  getOpticConversation,
  uploadOpticImage,
} from "@/lib/api";

interface UseOpticChatReturn {
  messages: OpticMessage[];
  plan: OpticPlan | null;
  conversation: OpticConversation | null;
  isLoading: boolean;
  error: string | null;
  toolResults: OpticToolResult[];
  sendMessage: (text: string, images?: File[]) => Promise<void>;
  startSession: (data: {
    campaign_id: string;
    caption_text: string;
    niche_style?: string;
    custom_style_prompt?: string;
  }) => Promise<void>;
  loadConversation: (conversationId: string) => Promise<void>;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

export function useOpticChat(): UseOpticChatReturn {
  const [messages, setMessages] = useState<OpticMessage[]>([]);
  const [plan, setPlan] = useState<OpticPlan | null>(null);
  const [conversation, setConversation] = useState<OpticConversation | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toolResults, setToolResults] = useState<OpticToolResult[]>([]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 100);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const startSession = useCallback(
    async (data: {
      campaign_id: string;
      caption_text: string;
      niche_style?: string;
      custom_style_prompt?: string;
    }) => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await startOpticSession(data);
        setConversation(result.conversation);
        setMessages(result.messages);
        setPlan(result.plan);
        setToolResults(result.tool_results || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to start session");
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  const loadConversation = useCallback(async (conversationId: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await getOpticConversation(conversationId);
      setConversation(result.conversation);
      setMessages(result.messages);
      setPlan(result.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load conversation");
    } finally {
      setIsLoading(false);
    }
  }, []);

  const sendMessage = useCallback(
    async (text: string, images?: File[]) => {
      if (!conversation) {
        setError("No active conversation");
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        // Upload images first if any
        let imageUrls: string[] | undefined;
        if (images && images.length > 0) {
          const uploads = await Promise.all(images.map(uploadOpticImage));
          imageUrls = uploads.map((u) => `/api/uploads/${u.filename}`);
        }

        const result = await sendOpticMessage({
          conversation_id: conversation.id,
          message: text,
          image_urls: imageUrls,
        });

        setConversation(result.conversation);
        setMessages((prev) => {
          // Merge new messages, avoiding duplicates by id
          const existingIds = new Set(prev.map((m) => m.id));
          const newMsgs = result.messages.filter((m) => !existingIds.has(m.id));
          return [...prev, ...newMsgs];
        });
        setPlan(result.plan);
        setToolResults((prev) => [...prev, ...(result.tool_results || [])]);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to send message");
      } finally {
        setIsLoading(false);
      }
    },
    [conversation]
  );

  return {
    messages,
    plan,
    conversation,
    isLoading,
    error,
    toolResults,
    sendMessage,
    startSession,
    loadConversation,
    messagesEndRef,
  };
}
