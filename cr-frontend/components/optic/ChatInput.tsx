"use client";

import { useState, useRef, useCallback } from "react";
import { Paperclip, Send, X } from "lucide-react";

interface ChatInputProps {
  onSend: (text: string, images?: File[]) => Promise<void>;
  isLoading: boolean;
}

export default function ChatInput({ onSend, isLoading }: ChatInputProps) {
  const [text, setText] = useState("");
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = useCallback(async () => {
    const trimmed = text.trim();
    if (!trimmed && pendingImages.length === 0) return;
    if (isLoading) return;

    const images = pendingImages.length > 0 ? [...pendingImages] : undefined;
    setText("");
    setPendingImages([]);
    await onSend(trimmed || "See attached image(s)", images);
  }, [text, pendingImages, isLoading, onSend]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const images = files.filter((f) => f.type.startsWith("image/"));
    setPendingImages((prev) => [...prev, ...images]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeImage = (index: number) => {
    setPendingImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files);
    const images = files.filter((f) => f.type.startsWith("image/"));
    setPendingImages((prev) => [...prev, ...images]);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
  }, []);

  return (
    <div
      className="border-t border-terminal-border bg-terminal-surface p-3"
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      {/* Pending image previews */}
      {pendingImages.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {pendingImages.map((file, i) => (
            <div key={i} className="relative group">
              <img
                src={URL.createObjectURL(file)}
                alt={file.name}
                className="w-16 h-16 rounded border border-terminal-border object-cover"
              />
              <button
                onClick={() => removeImage(i)}
                className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X size={10} className="text-white" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-end gap-2">
        <button
          onClick={() => fileInputRef.current?.click()}
          className="p-2 text-terminal-muted hover:text-terminal-accent transition-colors shrink-0"
          title="Attach image"
        >
          <Paperclip size={18} />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={handleFileSelect}
        />
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Message Optic... (Shift+Enter for newline)"
          rows={1}
          className="flex-1 bg-terminal-bg border border-terminal-border rounded px-3 py-2 text-sm font-mono text-white placeholder:text-terminal-muted/50 resize-none focus:outline-none focus:border-terminal-accent min-h-[38px] max-h-[120px]"
          style={{
            height: "auto",
            minHeight: "38px",
          }}
          onInput={(e) => {
            const target = e.target as HTMLTextAreaElement;
            target.style.height = "auto";
            target.style.height = Math.min(target.scrollHeight, 120) + "px";
          }}
        />
        <button
          onClick={handleSend}
          disabled={isLoading || (!text.trim() && pendingImages.length === 0)}
          className="p-2 text-terminal-accent hover:text-white transition-colors disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
          title="Send message"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
