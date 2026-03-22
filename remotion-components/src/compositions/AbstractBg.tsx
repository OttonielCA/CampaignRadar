import React from "react";
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
} from "remotion";
import type { AbstractBgProps } from "../types";
import { getPreset } from "../styles/presets";

// Seeded pseudo-random for deterministic renders
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const WIDTH = 1080;
const HEIGHT = 1920;

export const AbstractBg: React.FC<AbstractBgProps> = ({ preset, variant }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const style = getPreset(preset);

  const progress = frame / durationInFrames;

  return (
    <AbsoluteFill style={{ backgroundColor: style.colors[0] }}>
      {variant === "particles" && (
        <Particles colors={style.colors} frame={frame} progress={progress} />
      )}
      {variant === "geometric" && (
        <Geometric colors={style.colors} frame={frame} progress={progress} />
      )}
      {variant === "gradient_flow" && (
        <GradientFlow
          colors={style.colors}
          frame={frame}
          progress={progress}
        />
      )}
      {variant === "grid_pulse" && (
        <GridPulse colors={style.colors} frame={frame} progress={progress} />
      )}
    </AbsoluteFill>
  );
};

const Particles: React.FC<{
  colors: string[];
  frame: number;
  progress: number;
}> = ({ colors, frame }) => {
  const rand = seededRandom(42);
  const particles = Array.from({ length: 40 }, (_, i) => ({
    x: rand() * WIDTH,
    y: rand() * HEIGHT,
    size: 4 + rand() * 12,
    speed: 0.5 + rand() * 2,
    colorIndex: Math.floor(rand() * 3) + 1,
    phase: rand() * Math.PI * 2,
  }));

  return (
    <svg width={WIDTH} height={HEIGHT}>
      {particles.map((p, i) => {
        const y = (p.y + frame * p.speed) % (HEIGHT + 40) - 20;
        const x = p.x + Math.sin(frame * 0.03 + p.phase) * 30;
        const opacity = interpolate(
          Math.sin(frame * 0.05 + p.phase),
          [-1, 1],
          [0.2, 0.8]
        );
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={p.size}
            fill={colors[p.colorIndex]}
            opacity={opacity}
          />
        );
      })}
    </svg>
  );
};

const Geometric: React.FC<{
  colors: string[];
  frame: number;
  progress: number;
}> = ({ colors, frame }) => {
  const rand = seededRandom(123);
  const shapes = Array.from({ length: 15 }, (_, i) => ({
    cx: rand() * WIDTH,
    cy: rand() * HEIGHT,
    size: 40 + rand() * 120,
    rotation: rand() * 360,
    rotSpeed: (rand() - 0.5) * 2,
    colorIndex: Math.floor(rand() * 3) + 1,
    type: rand() > 0.5 ? ("rect" as const) : ("triangle" as const),
  }));

  return (
    <svg width={WIDTH} height={HEIGHT}>
      {shapes.map((s, i) => {
        const rot = s.rotation + frame * s.rotSpeed;
        const scale = 0.8 + Math.sin(frame * 0.04 + i) * 0.2;
        const transform = `translate(${s.cx}, ${s.cy}) rotate(${rot}) scale(${scale})`;
        const opacity = 0.15 + Math.sin(frame * 0.03 + i * 0.5) * 0.1;

        if (s.type === "rect") {
          return (
            <rect
              key={i}
              x={-s.size / 2}
              y={-s.size / 2}
              width={s.size}
              height={s.size}
              fill="none"
              stroke={colors[s.colorIndex]}
              strokeWidth={2}
              opacity={opacity}
              transform={transform}
            />
          );
        }
        const h = s.size * 0.866;
        return (
          <polygon
            key={i}
            points={`0,${-h / 2} ${s.size / 2},${h / 2} ${-s.size / 2},${h / 2}`}
            fill="none"
            stroke={colors[s.colorIndex]}
            strokeWidth={2}
            opacity={opacity}
            transform={transform}
          />
        );
      })}
    </svg>
  );
};

const GradientFlow: React.FC<{
  colors: string[];
  frame: number;
  progress: number;
}> = ({ colors, frame }) => {
  const offset1 = frame * 0.5;
  const offset2 = frame * 0.3;

  return (
    <svg width={WIDTH} height={HEIGHT}>
      <defs>
        <radialGradient id="gf1" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor={colors[1]} stopOpacity={0.6} />
          <stop offset="100%" stopColor={colors[0]} stopOpacity={0} />
        </radialGradient>
        <radialGradient id="gf2" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors[2]} stopOpacity={0.4} />
          <stop offset="100%" stopColor={colors[0]} stopOpacity={0} />
        </radialGradient>
        <radialGradient id="gf3" cx="50%" cy="50%" r="40%">
          <stop offset="0%" stopColor={colors[3]} stopOpacity={0.3} />
          <stop offset="100%" stopColor={colors[0]} stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse
        cx={WIDTH / 2 + Math.sin(frame * 0.02) * 200}
        cy={HEIGHT / 3 + Math.cos(frame * 0.015) * 150 + offset1}
        rx={500}
        ry={500}
        fill="url(#gf1)"
      />
      <ellipse
        cx={WIDTH / 2 + Math.cos(frame * 0.025) * 250}
        cy={(HEIGHT * 2) / 3 + Math.sin(frame * 0.02) * 100 + offset2}
        rx={400}
        ry={400}
        fill="url(#gf2)"
      />
      <ellipse
        cx={WIDTH / 2 + Math.sin(frame * 0.03 + 1) * 180}
        cy={HEIGHT / 2 + Math.cos(frame * 0.018 + 2) * 200}
        rx={300}
        ry={300}
        fill="url(#gf3)"
      />
    </svg>
  );
};

const GridPulse: React.FC<{
  colors: string[];
  frame: number;
  progress: number;
}> = ({ colors, frame }) => {
  const cols = 12;
  const rows = 22;
  const cellW = WIDTH / cols;
  const cellH = HEIGHT / rows;
  const centerX = WIDTH / 2;
  const centerY = HEIGHT / 2;

  return (
    <svg width={WIDTH} height={HEIGHT}>
      {Array.from({ length: rows }, (_, row) =>
        Array.from({ length: cols }, (_, col) => {
          const x = col * cellW + cellW / 2;
          const y = row * cellH + cellH / 2;
          const dist = Math.sqrt(
            (x - centerX) ** 2 + (y - centerY) ** 2
          );
          const wave = Math.sin(frame * 0.08 - dist * 0.005);
          const opacity = interpolate(wave, [-1, 1], [0.05, 0.3]);
          const size = interpolate(wave, [-1, 1], [2, 6]);

          return (
            <circle
              key={`${row}-${col}`}
              cx={x}
              cy={y}
              r={size}
              fill={colors[wave > 0.3 ? 3 : 2]}
              opacity={opacity}
            />
          );
        })
      )}
    </svg>
  );
};
