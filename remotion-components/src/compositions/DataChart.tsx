import React from "react";
import {
  AbsoluteFill,
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Easing,
} from "remotion";
import type { DataChartProps } from "../types";
import { getPreset } from "../styles/presets";
import { getFontFamily } from "../styles/fonts";
import { useEntrance } from "../styles/animations";

const CHART_PADDING = 80;
const CHART_TOP = 200;
const CHART_BOTTOM = 1600;
const CHART_LEFT = 120;
const CHART_RIGHT = 1000;

export const DataChart: React.FC<DataChartProps> = ({
  preset,
  chartType,
  data,
  title,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const style = getPreset(preset);
  const titleEntrance = useEntrance(style.animationStyle);

  const maxValue = Math.max(...data.map((d) => d.value), 1);
  const chartWidth = CHART_RIGHT - CHART_LEFT;
  const chartHeight = CHART_BOTTOM - CHART_TOP;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: style.colors[0],
        padding: CHART_PADDING,
      }}
    >
      {title && (
        <div
          style={{
            fontFamily: getFontFamily(style.fonts[0]),
            fontSize: 42,
            fontWeight: 700,
            color: style.colors[3],
            textAlign: "center",
            marginTop: 40,
            opacity: titleEntrance.opacity,
            transform: `translateY(${titleEntrance.translateY}px)`,
          }}
        >
          {title}
        </div>
      )}
      <svg
        viewBox={`0 0 ${CHART_RIGHT + 40} ${CHART_BOTTOM + 100}`}
        style={{
          position: "absolute",
          top: CHART_PADDING + 80,
          left: CHART_PADDING,
          right: CHART_PADDING,
          bottom: CHART_PADDING,
        }}
      >
        {/* Axis lines */}
        <line
          x1={CHART_LEFT}
          y1={CHART_TOP}
          x2={CHART_LEFT}
          y2={CHART_BOTTOM}
          stroke={style.colors[2]}
          strokeWidth={2}
          strokeOpacity={0.3}
        />
        <line
          x1={CHART_LEFT}
          y1={CHART_BOTTOM}
          x2={CHART_RIGHT}
          y2={CHART_BOTTOM}
          stroke={style.colors[2]}
          strokeWidth={2}
          strokeOpacity={0.3}
        />

        {chartType === "bar"
          ? data.map((d, i) => {
              const barWidth = chartWidth / data.length - 20;
              const barX =
                CHART_LEFT + (chartWidth / data.length) * i + 10;
              const fullBarHeight = (d.value / maxValue) * chartHeight;
              const growProgress = interpolate(
                frame,
                [i * 5, i * 5 + 20],
                [0, 1],
                {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                  easing: Easing.out(Easing.cubic),
                }
              );
              const barHeight = fullBarHeight * growProgress;

              return (
                <g key={i}>
                  <rect
                    x={barX}
                    y={CHART_BOTTOM - barHeight}
                    width={barWidth}
                    height={barHeight}
                    fill={style.colors[3]}
                    rx={4}
                  />
                  <text
                    x={barX + barWidth / 2}
                    y={CHART_BOTTOM + 40}
                    textAnchor="middle"
                    fill={style.colors[2]}
                    fontSize={20}
                    fontFamily={getFontFamily(style.fonts[1])}
                  >
                    {d.label}
                  </text>
                  {growProgress > 0.9 && (
                    <text
                      x={barX + barWidth / 2}
                      y={CHART_BOTTOM - barHeight - 12}
                      textAnchor="middle"
                      fill={style.colors[3]}
                      fontSize={22}
                      fontWeight={700}
                      fontFamily={getFontFamily(style.fonts[0])}
                    >
                      {d.value}
                    </text>
                  )}
                </g>
              );
            })
          : (() => {
              const points = data.map((d, i) => ({
                x:
                  CHART_LEFT +
                  (i / Math.max(data.length - 1, 1)) * chartWidth,
                y: CHART_BOTTOM - (d.value / maxValue) * chartHeight,
              }));
              const pathD = points
                .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`)
                .join(" ");
              const totalLength = 2000;
              const drawProgress = interpolate(
                frame,
                [0, durationInFrames * 0.6],
                [0, 1],
                {
                  extrapolateRight: "clamp",
                  easing: Easing.out(Easing.ease),
                }
              );

              return (
                <>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={style.colors[3]}
                    strokeWidth={4}
                    strokeDasharray={totalLength}
                    strokeDashoffset={totalLength * (1 - drawProgress)}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {points.map((p, i) => {
                    const pointProgress = interpolate(
                      frame,
                      [
                        (i / data.length) * durationInFrames * 0.6,
                        (i / data.length) * durationInFrames * 0.6 + 10,
                      ],
                      [0, 1],
                      {
                        extrapolateLeft: "clamp",
                        extrapolateRight: "clamp",
                      }
                    );
                    return (
                      <g key={i}>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={8 * pointProgress}
                          fill={style.colors[3]}
                        />
                        {pointProgress > 0.9 && (
                          <text
                            x={p.x}
                            y={p.y - 20}
                            textAnchor="middle"
                            fill={style.colors[3]}
                            fontSize={20}
                            fontWeight={700}
                            fontFamily={getFontFamily(style.fonts[0])}
                          >
                            {data[i].value}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </>
              );
            })()}
      </svg>
    </AbsoluteFill>
  );
};
