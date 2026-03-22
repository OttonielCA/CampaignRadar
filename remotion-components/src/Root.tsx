import React from "react";
import { Composition } from "remotion";
import { KineticText } from "./compositions/KineticText";
import { StatCounter } from "./compositions/StatCounter";
import { StepReveal } from "./compositions/StepReveal";
import { DataChart } from "./compositions/DataChart";
import { AbstractBg } from "./compositions/AbstractBg";
import { BrandEndCard } from "./compositions/BrandEndCard";
import {
  kineticTextSchema,
  statCounterSchema,
  stepRevealSchema,
  dataChartSchema,
  abstractBgSchema,
  brandEndCardSchema,
} from "./schemas";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="KineticText"
        component={KineticText}
        schema={kineticTextSchema}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          preset: "business_clean",
          text: "Your Story Starts Here",
          subtitle: "Powered by Optic Engine",
        }}
      />
      <Composition
        id="StatCounter"
        component={StatCounter}
        schema={statCounterSchema}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          preset: "finance_trust",
          value: 12500,
          prefix: "$",
          label: "Revenue this month",
        }}
      />
      <Composition
        id="StepReveal"
        component={StepReveal}
        schema={stepRevealSchema}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          preset: "education_clear",
          items: [
            "Paste your captions",
            "Choose a visual style",
            "Generate b-roll assets",
            "Download and edit",
          ],
          title: "How It Works",
          style: "numbered",
        }}
      />
      <Composition
        id="DataChart"
        component={DataChart}
        schema={dataChartSchema}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          preset: "tech_dark",
          chartType: "bar",
          data: [
            { label: "Mon", value: 120 },
            { label: "Tue", value: 350 },
            { label: "Wed", value: 280 },
            { label: "Thu", value: 490 },
            { label: "Fri", value: 410 },
          ],
          title: "Weekly Performance",
        }}
      />
      <Composition
        id="AbstractBg"
        component={AbstractBg}
        schema={abstractBgSchema}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          preset: "gaming_neon",
          variant: "particles",
        }}
      />
      <Composition
        id="BrandEndCard"
        component={BrandEndCard}
        schema={brandEndCardSchema}
        durationInFrames={90}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          preset: "beauty_soft",
          headline: "Thanks for Watching",
          subtext: "Subscribe for more content",
        }}
      />
    </>
  );
};
