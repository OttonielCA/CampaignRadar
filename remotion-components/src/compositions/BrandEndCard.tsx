import React from "react";
import { AbsoluteFill, Img } from "remotion";
import type { BrandEndCardProps } from "../types";
import { getPreset } from "../styles/presets";
import { getFontFamily } from "../styles/fonts";
import { useEntrance } from "../styles/animations";

export const BrandEndCard: React.FC<BrandEndCardProps> = ({
  preset,
  headline,
  subtext,
  logoUrl,
}) => {
  const style = getPreset(preset);
  // Always uses smooth_fade regardless of preset animation
  const entrance = useEntrance("smooth_fade");

  return (
    <AbsoluteFill
      style={{
        backgroundColor: style.colors[0],
        justifyContent: "center",
        alignItems: "center",
        padding: 80,
      }}
    >
      <div
        style={{
          opacity: entrance.opacity,
          transform: `translateY(${entrance.translateY}px)`,
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 32,
        }}
      >
        {logoUrl && (
          <Img
            src={logoUrl}
            style={{
              width: 200,
              height: 200,
              objectFit: "contain",
              marginBottom: 20,
            }}
          />
        )}
        {headline && (
          <div
            style={{
              fontFamily: getFontFamily(style.fonts[0]),
              fontSize: 56,
              fontWeight: 700,
              color: style.colors[3],
              lineHeight: 1.2,
            }}
          >
            {headline}
          </div>
        )}
        {subtext && (
          <div
            style={{
              fontFamily: getFontFamily(style.fonts[1]),
              fontSize: 28,
              color: style.colors[2],
              lineHeight: 1.5,
              maxWidth: 800,
            }}
          >
            {subtext}
          </div>
        )}
        {/* Decorative accent line */}
        <div
          style={{
            width: 120,
            height: 4,
            backgroundColor: style.colors[3],
            borderRadius: 2,
            marginTop: 16,
          }}
        />
      </div>
    </AbsoluteFill>
  );
};
