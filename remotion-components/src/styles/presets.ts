import type { PresetKey, StylePreset } from "../types";

export const STYLE_PRESETS: Record<PresetKey, StylePreset> = {
  business_clean: {
    label: "Business / Corporate",
    colors: ["#1a1a2e", "#16213e", "#0f3460", "#e94560"],
    fonts: ["Inter", "Space Grotesk"],
    animationStyle: "smooth_fade",
    imageStyle: "corporate, professional, clean, minimalist",
  },
  beauty_soft: {
    label: "Beauty / Skincare",
    colors: ["#fdf2f8", "#fbcfe8", "#f9a8d4", "#ec4899"],
    fonts: ["Playfair Display", "Lora"],
    animationStyle: "gentle_float",
    imageStyle: "soft, elegant, pastel, beauty, luxurious",
  },
  tech_dark: {
    label: "Tech / SaaS",
    colors: ["#0d1117", "#161b22", "#30363d", "#58a6ff"],
    fonts: ["JetBrains Mono", "Inter"],
    animationStyle: "glitch_slide",
    imageStyle: "futuristic, dark, neon accents, tech, digital",
  },
  fitness_bold: {
    label: "Fitness / Health",
    colors: ["#1a1a1a", "#ff6b35", "#f7c948", "#ffffff"],
    fonts: ["Oswald", "Roboto Condensed"],
    animationStyle: "slam",
    imageStyle: "bold, energetic, dynamic, athletic, powerful",
  },
  gaming_neon: {
    label: "Gaming / Esports",
    colors: ["#0a0a0a", "#7c3aed", "#06b6d4", "#22d3ee"],
    fonts: ["Press Start 2P", "Exo 2"],
    animationStyle: "glitch_slide",
    imageStyle: "neon, cyberpunk, gaming, vibrant, electric",
  },
  food_warm: {
    label: "Food / Cooking",
    colors: ["#fefce8", "#f59e0b", "#d97706", "#92400e"],
    fonts: ["Merriweather", "Nunito"],
    animationStyle: "gentle_float",
    imageStyle: "warm, appetizing, rustic, cozy, natural lighting",
  },
  finance_trust: {
    label: "Finance / Crypto",
    colors: ["#0f172a", "#1e3a5f", "#22c55e", "#f8fafc"],
    fonts: ["IBM Plex Sans", "Space Mono"],
    animationStyle: "smooth_fade",
    imageStyle: "trustworthy, clean, data-driven, professional, charts",
  },
  lifestyle_vibrant: {
    label: "Lifestyle / Travel",
    colors: ["#ffffff", "#f472b6", "#8b5cf6", "#06b6d4"],
    fonts: ["Poppins", "Dancing Script"],
    animationStyle: "slide_up",
    imageStyle: "vibrant, colorful, lifestyle, travel, aspirational",
  },
  education_clear: {
    label: "Education / Courses",
    colors: ["#f8fafc", "#3b82f6", "#1e40af", "#1e293b"],
    fonts: ["Source Sans 3", "Fira Code"],
    animationStyle: "typewriter",
    imageStyle: "clean, educational, diagrams, whiteboard, clear",
  },
  music_creative: {
    label: "Music / Entertainment",
    colors: ["#18181b", "#a855f7", "#ec4899", "#facc15"],
    fonts: ["Bebas Neue", "Righteous"],
    animationStyle: "slam",
    imageStyle: "creative, artistic, music, expressive, bold colors",
  },
};

export function getPreset(key: PresetKey): StylePreset {
  return STYLE_PRESETS[key];
}
