import { createFileRoute } from "@tanstack/react-router";
import { Game } from "@/game/Game";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Sky Aces — Cinematic Fighter Jet Campaign" },
      { name: "description", content: "Fly the F-22, Su-57, Su-27, J-20 and F-16 across 22 cinematic missions with wingmen, missiles, weather and naval battles." },
      { property: "og:title", content: "Sky Aces — Cinematic Fighter Jet Campaign" },
      { property: "og:description", content: "A 3D mobile fighter jet simulator with 22 story missions and bomber escort, 10 maps and dynamic weather." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});
