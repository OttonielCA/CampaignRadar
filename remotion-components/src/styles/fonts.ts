import {
  loadFont as loadInter,
  fontFamily as interFamily,
} from "@remotion/google-fonts/Inter";
import {
  loadFont as loadSpaceGrotesk,
  fontFamily as spaceGroteskFamily,
} from "@remotion/google-fonts/SpaceGrotesk";
import {
  loadFont as loadPlayfairDisplay,
  fontFamily as playfairDisplayFamily,
} from "@remotion/google-fonts/PlayfairDisplay";
import {
  loadFont as loadLora,
  fontFamily as loraFamily,
} from "@remotion/google-fonts/Lora";
import {
  loadFont as loadJetBrainsMono,
  fontFamily as jetBrainsMonoFamily,
} from "@remotion/google-fonts/JetBrainsMono";
import {
  loadFont as loadOswald,
  fontFamily as oswaldFamily,
} from "@remotion/google-fonts/Oswald";
import {
  loadFont as loadRobotoCondensed,
  fontFamily as robotoCondensedFamily,
} from "@remotion/google-fonts/RobotoCondensed";
import {
  loadFont as loadPressStart2P,
  fontFamily as pressStart2PFamily,
} from "@remotion/google-fonts/PressStart2P";
import {
  loadFont as loadExo2,
  fontFamily as exo2Family,
} from "@remotion/google-fonts/Exo2";
import {
  loadFont as loadMerriweather,
  fontFamily as merriweatherFamily,
} from "@remotion/google-fonts/Merriweather";
import {
  loadFont as loadNunito,
  fontFamily as nunitoFamily,
} from "@remotion/google-fonts/Nunito";
import {
  loadFont as loadIBMPlexSans,
  fontFamily as ibmPlexSansFamily,
} from "@remotion/google-fonts/IBMPlexSans";
import {
  loadFont as loadSpaceMono,
  fontFamily as spaceMonoFamily,
} from "@remotion/google-fonts/SpaceMono";
import {
  loadFont as loadPoppins,
  fontFamily as poppinsFamily,
} from "@remotion/google-fonts/Poppins";
import {
  loadFont as loadDancingScript,
  fontFamily as dancingScriptFamily,
} from "@remotion/google-fonts/DancingScript";
import {
  loadFont as loadSourceSans3,
  fontFamily as sourceSans3Family,
} from "@remotion/google-fonts/SourceSans3";
import {
  loadFont as loadFiraCode,
  fontFamily as firaCodeFamily,
} from "@remotion/google-fonts/FiraCode";
import {
  loadFont as loadBebasNeue,
  fontFamily as bebasNeueFamily,
} from "@remotion/google-fonts/BebasNeue";
import {
  loadFont as loadRighteous,
  fontFamily as righteousFamily,
} from "@remotion/google-fonts/Righteous";

// Load fonts — normal style, limited weights/subsets
const opts = { subsets: ["latin"], weights: ["400", "700"] } as const;
const monoOpts = { subsets: ["latin"], weights: ["400"] } as const;

loadInter("normal", opts);
loadSpaceGrotesk("normal", opts);
loadPlayfairDisplay("normal", opts);
loadLora("normal", opts);
loadJetBrainsMono("normal", monoOpts);
loadOswald("normal", opts);
loadRobotoCondensed("normal", opts);
loadPressStart2P("normal", monoOpts);
loadExo2("normal", opts);
loadMerriweather("normal", opts);
loadNunito("normal", opts);
loadIBMPlexSans("normal", opts);
loadSpaceMono("normal", monoOpts);
loadPoppins("normal", opts);
loadDancingScript("normal", monoOpts);
loadSourceSans3("normal", opts);
loadFiraCode("normal", monoOpts);
loadBebasNeue("normal", monoOpts);
loadRighteous("normal", monoOpts);

const FONT_FAMILIES: Record<string, string> = {
  Inter: interFamily,
  "Space Grotesk": spaceGroteskFamily,
  "Playfair Display": playfairDisplayFamily,
  Lora: loraFamily,
  "JetBrains Mono": jetBrainsMonoFamily,
  Oswald: oswaldFamily,
  "Roboto Condensed": robotoCondensedFamily,
  "Press Start 2P": pressStart2PFamily,
  "Exo 2": exo2Family,
  Merriweather: merriweatherFamily,
  Nunito: nunitoFamily,
  "IBM Plex Sans": ibmPlexSansFamily,
  "Space Mono": spaceMonoFamily,
  Poppins: poppinsFamily,
  "Dancing Script": dancingScriptFamily,
  "Source Sans 3": sourceSans3Family,
  "Fira Code": firaCodeFamily,
  "Bebas Neue": bebasNeueFamily,
  Righteous: righteousFamily,
};

export function getFontFamily(name: string): string {
  return FONT_FAMILIES[name] ?? name;
}
