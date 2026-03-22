"use client";

interface PreviewEmbedProps {
  type: "video" | "image";
  url: string;
}

export default function PreviewEmbed({ type, url }: PreviewEmbedProps) {
  if (type === "video") {
    return (
      <video
        src={url}
        controls
        muted
        loop
        autoPlay
        playsInline
        className="max-w-[300px] rounded-lg border border-terminal-border bg-terminal-bg"
        style={{ aspectRatio: "9/16", maxHeight: "400px" }}
      />
    );
  }

  return (
    <img
      src={url}
      alt="Generated preview"
      className="max-w-[300px] rounded-lg border border-terminal-border"
      style={{ aspectRatio: "9/16", maxHeight: "400px", objectFit: "cover" }}
    />
  );
}
