import {
  useCurrentFrame,
  useVideoConfig,
  interpolate,
  Easing,
} from "remotion";
import type { AnimationStyle } from "../types";

interface EntranceValues {
  opacity: number;
  translateY: number;
  translateX: number;
  scale: number;
}

export function useEntrance(
  style: AnimationStyle,
  delay: number = 0
): EntranceValues {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const f = Math.max(0, frame - delay);

  const exitStart = durationInFrames - 15;
  const exitOpacity = interpolate(frame, [exitStart, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  let opacity = 1;
  let translateY = 0;
  let translateX = 0;
  let scale = 1;

  switch (style) {
    case "smooth_fade":
      opacity = interpolate(f, [0, 20], [0, 1], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.ease),
      });
      break;

    case "gentle_float":
      opacity = interpolate(f, [0, 25], [0, 1], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.ease),
      });
      translateY = interpolate(f, [0, 25], [30, 0], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.ease),
      });
      break;

    case "glitch_slide":
      opacity = interpolate(f, [0, 3], [0, 1], {
        extrapolateRight: "clamp",
      });
      translateX = interpolate(f, [0, 4, 6, 8, 12], [-200, 10, -5, 2, 0], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.ease),
      });
      break;

    case "slam":
      opacity = interpolate(f, [0, 2], [0, 1], {
        extrapolateRight: "clamp",
      });
      scale = interpolate(f, [0, 6, 10], [2.5, 0.95, 1], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.bounce),
      });
      break;

    case "slide_up":
      opacity = interpolate(f, [0, 15], [0, 1], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.ease),
      });
      translateY = interpolate(f, [0, 15], [80, 0], {
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.cubic),
      });
      break;

    case "typewriter":
      opacity = interpolate(f, [0, 1], [0, 1], {
        extrapolateRight: "clamp",
      });
      break;
  }

  return {
    opacity: opacity * exitOpacity,
    translateY,
    translateX,
    scale,
  };
}
