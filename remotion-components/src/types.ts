export type PresetKey =
  | "business_clean"
  | "beauty_soft"
  | "tech_dark"
  | "fitness_bold"
  | "gaming_neon"
  | "food_warm"
  | "finance_trust"
  | "lifestyle_vibrant"
  | "education_clear"
  | "music_creative";

export type AnimationStyle =
  | "smooth_fade"
  | "gentle_float"
  | "glitch_slide"
  | "slam"
  | "slide_up"
  | "typewriter";

export interface StylePreset {
  label: string;
  colors: [string, string, string, string];
  fonts: [string, string];
  animationStyle: AnimationStyle;
  imageStyle: string;
}

export interface KineticTextProps {
  preset: PresetKey;
  text: string;
  subtitle?: string;
  fontSize?: number;
}

export interface StatCounterProps {
  preset: PresetKey;
  value: number;
  suffix?: string;
  prefix?: string;
  label?: string;
}

export interface StepRevealProps {
  preset: PresetKey;
  items: string[];
  title?: string;
  style?: "numbered" | "bulleted";
}

export interface DataChartProps {
  preset: PresetKey;
  chartType: "bar" | "line";
  data: { label: string; value: number }[];
  title?: string;
}

export type AbstractBgVariant =
  | "particles"
  | "geometric"
  | "gradient_flow"
  | "grid_pulse";

export interface AbstractBgProps {
  preset: PresetKey;
  variant: AbstractBgVariant;
}

export interface BrandEndCardProps {
  preset: PresetKey;
  headline?: string;
  subtext?: string;
  logoUrl?: string;
}
