import { createFileRoute } from "@tanstack/react-router";
import { MechaStudio } from "@/mecha/MechaStudio";

export const Route = createFileRoute("/mecha")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Crimson Obsidian Mech — Animation System" },
      { name: "description", content: "Interactive 3D mecha: walk, run, fly, missile lockdown, punches, kicks, jet grab and throw, swimming and heavy landings." },
    ],
  }),
  component: MechaStudio,
});
