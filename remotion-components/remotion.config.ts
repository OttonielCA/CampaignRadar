import { Config } from "@remotion/cli/config";

// Default: VP9 WebM with transparency — plays on Windows + web browsers
Config.setCodec("vp9");
Config.setVideoImageFormat("png");
Config.setPixelFormat("yuva420p");

// For ProRes (Apple/DaVinci): npx remotion render src/index.ts KineticText out/test.mov --codec=prores --prores-profile=4444 --pixel-format=yuva444p10le
