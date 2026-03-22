import React from "react";
import { AbsoluteFill } from "remotion";
import type { StepRevealProps } from "../types";
import { getPreset } from "../styles/presets";
import { getFontFamily } from "../styles/fonts";
import { useEntrance } from "../styles/animations";

export const StepReveal: React.FC<StepRevealProps> = ({
  preset,
  items,
  title,
  style: listStyle = "numbered",
}) => {
  const presetStyle = getPreset(preset);
  const titleEntrance = useEntrance(presetStyle.animationStyle, 0);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: presetStyle.colors[0],
        justifyContent: "center",
        padding: 60,
      }}
    >
      {title && (
        <div
          style={{
            fontFamily: getFontFamily(presetStyle.fonts[0]),
            fontSize: 48,
            fontWeight: 700,
            color: presetStyle.colors[3],
            marginBottom: 40,
            opacity: titleEntrance.opacity,
            transform: `translateY(${titleEntrance.translateY}px)`,
          }}
        >
          {title}
        </div>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        {items.map((item, i) => (
          <StepItem
            key={i}
            index={i}
            text={item}
            listStyle={listStyle}
            preset={preset}
          />
        ))}
      </div>
    </AbsoluteFill>
  );
};

const StepItem: React.FC<{
  index: number;
  text: string;
  listStyle: "numbered" | "bulleted";
  preset: StepRevealProps["preset"];
}> = ({ index, text, listStyle, preset }) => {
  const style = getPreset(preset);
  const entrance = useEntrance(style.animationStyle, index * 15);
  const marker = listStyle === "numbered" ? `${index + 1}.` : "•";

  return (
    <div
      style={{
        opacity: entrance.opacity,
        transform: `translateX(${entrance.translateX}px) translateY(${entrance.translateY}px) scale(${entrance.scale})`,
        display: "flex",
        alignItems: "baseline",
        gap: 16,
      }}
    >
      <span
        style={{
          fontFamily: getFontFamily(style.fonts[0]),
          fontSize: 36,
          fontWeight: 700,
          color: style.colors[3],
          minWidth: 40,
        }}
      >
        {marker}
      </span>
      <span
        style={{
          fontFamily: getFontFamily(style.fonts[1]),
          fontSize: 28,
          color: style.colors[2],
          lineHeight: 1.4,
        }}
      >
        {text}
      </span>
    </div>
  );
};
