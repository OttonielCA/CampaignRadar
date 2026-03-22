"use client";

import { useState, useCallback } from "react";
import { Upload, X } from "lucide-react";

interface ImageUploadProps {
  onUpload: (files: File[]) => void;
  maxFiles?: number;
}

export default function ImageUpload({ onUpload, maxFiles = 5 }: ImageUploadProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [previews, setPreviews] = useState<{ file: File; url: string }[]>([]);

  const handleFiles = useCallback(
    (files: FileList | File[]) => {
      const imageFiles = Array.from(files)
        .filter((f) => f.type.startsWith("image/"))
        .slice(0, maxFiles - previews.length);

      if (imageFiles.length === 0) return;

      const newPreviews = imageFiles.map((file) => ({
        file,
        url: URL.createObjectURL(file),
      }));
      const updated = [...previews, ...newPreviews];
      setPreviews(updated);
      onUpload(updated.map((p) => p.file));
    },
    [previews, maxFiles, onUpload]
  );

  const removeFile = (index: number) => {
    const updated = previews.filter((_, i) => i !== index);
    setPreviews(updated);
    onUpload(updated.map((p) => p.file));
  };

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`border-2 border-dashed rounded-lg p-4 text-center transition-colors cursor-pointer ${
          isDragging
            ? "border-terminal-accent bg-terminal-accent/5"
            : "border-terminal-border/50 hover:border-terminal-border"
        }`}
        onClick={() => {
          const input = document.createElement("input");
          input.type = "file";
          input.accept = "image/*";
          input.multiple = true;
          input.onchange = () => input.files && handleFiles(input.files);
          input.click();
        }}
      >
        <Upload size={20} className="mx-auto text-terminal-muted mb-1" />
        <p className="text-xs font-mono text-terminal-muted">
          Drop images or click to upload
        </p>
      </div>

      {previews.length > 0 && (
        <div className="flex flex-wrap gap-2 mt-2">
          {previews.map((p, i) => (
            <div key={i} className="relative group">
              <img
                src={p.url}
                alt={p.file.name}
                className="w-20 h-20 rounded border border-terminal-border object-cover"
              />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeFile(i);
                }}
                className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X size={12} className="text-white" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
