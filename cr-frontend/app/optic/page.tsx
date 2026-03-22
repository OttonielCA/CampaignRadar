"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import OpticStudio from "@/components/optic/OpticStudio";

function OpticContent() {
  const searchParams = useSearchParams();
  const campaignId = searchParams.get("campaign") ?? undefined;

  return <OpticStudio initialCampaignId={campaignId} />;
}

export default function OpticPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center h-full">
          <div className="text-terminal-muted font-mono text-sm">
            Loading Optic...
          </div>
        </div>
      }
    >
      <OpticContent />
    </Suspense>
  );
}
