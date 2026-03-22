import React from "react";
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Easing,
} from "remotion";
import type { StatCounterProps } from "../types";
import { getPreset } from "../styles/presets";
import { getFontFamily } from "../styles/fonts";
import { useEntrance } from "../styles/animations";

export const StatCounter: React.FC<StatCounterProps> = ({
  preset,
  value,
  suffix = "",
  prefix = "",
  label,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const style = getPreset(preset);
  const entrance = useEntrance(style.animationStyle);

  const countEnd = Math.floor(durationInFrames * 0.7);
  const currentValue = Math.round(
    interpolate(frame, [0, countEnd], [0, value], {
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    })
  );

  const displayValue = `${prefix}${currentValue.toLocaleString()}${suffix}`;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: style.colors[0],
        justifyContent: "center",
        alignItems: "center",
        padding: 60,
      }}
    >
      <div
        style={{
          opacity: entrance.opacity,
          transform: `translateX(${entrance.translateX}px) translateY(${entrance.translateY}px) scale(${entrance.scale})`,
          textAlign: "center",
        }}
      >
        <div
          style={{
            fontFamily: getFontFamily(style.fonts[0]),
            fontSize: 120,
            fontWeight: 800,
            color: style.colors[3],
            lineHeight: 1,
          }}
        >
          {displayValue}
        </div>
        {label && (
          <div
            style={{
              fontFamily: getFontFamily(style.fonts[1]),
              fontSize: 32,
              color: style.colors[2],
              marginTop: 20,
              fontWeight: 400,
              letterSpacing: 2,
              textTransform: "uppercase",
            }}
          >
            {label}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
