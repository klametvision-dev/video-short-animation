import { loadFont } from "@remotion/google-fonts/SourceSerif4";

loadFont("italic", { weights: ["700"], subsets: ["latin"] });

export const { fontFamily } = loadFont("normal", {
  weights: ["700"],
  subsets: ["latin"],
});
