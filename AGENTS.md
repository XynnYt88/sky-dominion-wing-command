<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Game conventions
- The game uses Three.js with the `3d-game` skill; read it before changes to the game, rendering or performance because rendering issues need cause-aware fixes.
- Aircraft physics uses +Z forward, +Y up, and local +X screen-left; measured GLB corrections live in MODEL_FIX so visual transforms never alter flight attitude.
- Keep terrain clearance, bank measurement, and health recovery in browser-safe flight-rules.ts with regression tests so simulation and tests share the same rules.
- Select only English device voices through voice-rules.ts; browser speech cannot guarantee studio voice quality or a Web Audio radio filter.
- Development verification uses ?mission=N and window.__game.state / sim(seconds); the scene exposes data-scene-ready, and mission shortcuts are disabled in production.
- Imported GLBs use skeleton-aware cloning and a corrective wrapper that preserves source root transforms; posed bounds normalize length and each animated instance owns its mixer.
- Mission 21 encounter constants and chapter/ending decisions live in browser-safe apex-rules.ts; its world uses a submerged seabed without altering terrain in other missions and waits for shark asset readiness before advancing.

- Keep Cobra/brake constants in flight-rules.ts and Mission 22 route/terrain/timing in deep-strike-rules.ts; World owns simulation and Scene only follows cinematic state, so mission timing is testable without rendering.
- PSM Kulbit/spin pose and limits live in psm-rules.ts; one edge-triggered input alternates modes after accepted maneuvers, keeping touch and keyboard behavior identical.
- HUD boresight/flight-path projection runs after the camera and updates DOM refs without React frame updates; marker math follows the flight quaternion rather than model transforms.
- Uploaded environment models use shared instanced geometry and materials, normalized once with ground-level origins; animated jet clips are separated into gear and weapon tracks on per-instance mixers.
- Hydraulic erosion is baked once per map in terrain.ts as a delta grid added to the analytic height, so physics, props and the rendered mesh share the same carved terrain; terrain colour is per-pixel texture splatting in Scene.tsx's terrainSplatMaterial.
- SunShafts (god rays) takes over the frame render with useFrame priority 1 and is mounted only on high/ultra quality in clear day/dawn/dusk; shock diamonds live in fx/ShockDiamonds.tsx and show only in afterburner.
