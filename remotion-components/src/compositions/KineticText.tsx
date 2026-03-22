import React from "react";
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
} from "remotion";
import type { KineticTextProps } from "../types";
import { getPreset } from "../styles/presets";
import { getFontFamily } from "../styles/fonts";
import { useEntrance } from "../styles/animations";

export const KineticText: React.FC<KineticTextProps> = ({
  preset,
  text,
  subtitle,
  fontSize = 72,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const style = getPreset(preset);
  const entrance = useEntrance(style.animationStyle);

  const isTypewriter = style.animationStyle === "typewriter";
  const charsToShow = isTypewriter
    ? Math.floor(
        interpolate(frame, [0, durationInFrames * 0.6], [0, text.length], {
          extrapolateRight: "clamp",
        })
      )
    : text.length;

  const displayText = isTypewriter ? text.slice(0, charsToShow) : text;
  const showCursor =
    isTypewriter && charsToShow < text.length && frame % 16 < 8;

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
            fontSize,
            fontWeight: 700,
            color: style.colors[3],
            lineHeight: 1.2,
            letterSpacing: -1,
          }}
        >
          {displayText}
          {showCursor && (
            <span style={{ color: style.colors[2] }}>|</span>
          )}
        </div>
        {subtitle && (
          <div
            style={{
              fontFamily: getFontFamily(style.fonts[1]),
              fontSize: fontSize * 0.4,
              color: style.colors[2],
              marginTop: 24,
              fontWeight: 400,
            }}
          >
            {subtitle}
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
};
