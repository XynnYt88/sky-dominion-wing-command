/**
 * Offline entry for the Android (Capacitor) build.
 *
 * The web version is a TanStack Start app (server-rendered shell + client routes). Capacitor needs a
 * static index.html, so this entry mounts the same game screens client-side with a hash router:
 * "/" → Game, "#/mecha" → Mecha Studio. Fonts and every 3D model are bundled, nothing is fetched online.
 */
import "@fontsource/chakra-petch/400.css";
import "@fontsource/chakra-petch/600.css";
import "@fontsource/chakra-petch/700.css";
import "@fontsource/share-tech-mono/400.css";
import "../src/styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  RouterProvider,
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { Game } from "@/game/Game";
import { MechaStudio } from "@/mecha/MechaStudio";
import { setupNativeShell } from "./native-shell";

const queryClient = new QueryClient();
const rootRoute = createRootRoute({
  component: () => (
    <QueryClientProvider client={queryClient}>
      <Outlet />
    </QueryClientProvider>
  ),
});
const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: "/", component: Game }),
  createRoute({ getParentRoute: () => rootRoute, path: "/mecha", component: MechaStudio }),
]);
const router = createRouter({ routeTree, history: createHashHistory() });

declare module "@tanstack/react-router" {
  interface Register {
    nativeRouter: typeof router;
  }
}

setupNativeShell();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
