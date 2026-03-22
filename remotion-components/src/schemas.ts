import { z } from "zod";

const presetEnum = z.enum([
  "business_clean",
  "beauty_soft",
  "tech_dark",
  "fitness_bold",
  "gaming_neon",
  "food_warm",
  "finance_trust",
  "lifestyle_vibrant",
  "education_clear",
  "music_creative",
]);

export const kineticTextSchema = z.object({
  preset: presetEnum,
  text: z.string(),
  subtitle: z.optional(z.string()),
  fontSize: z.optional(z.number()),
});

export const statCounterSchema = z.object({
  preset: presetEnum,
  value: z.number(),
  suffix: z.optional(z.string()),
  prefix: z.optional(z.string()),
  label: z.optional(z.string()),
});

export const stepRevealSchema = z.object({
  preset: presetEnum,
  items: z.array(z.string()),
  title: z.optional(z.string()),
  style: z.optional(z.enum(["numbered", "bulleted"])),
});

export const dataChartSchema = z.object({
  preset: presetEnum,
  chartType: z.enum(["bar", "line"]),
  data: z.array(z.object({ label: z.string(), value: z.number() })),
  title: z.optional(z.string()),
});

export const abstractBgSchema = z.object({
  preset: presetEnum,
  variant: z.enum(["particles", "geometric", "gradient_flow", "grid_pulse"]),
});

export const brandEndCardSchema = z.object({
  preset: presetEnum,
  headline: z.optional(z.string()),
  subtext: z.optional(z.string()),
  logoUrl: z.optional(z.string()),
});
