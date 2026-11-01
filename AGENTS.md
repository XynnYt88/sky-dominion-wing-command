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
- Aircraft physics uses +Z forward, +Y up, and local +X screen-left; measured GLB corrections live in MODEL_FIX so visual transforms never alter flight attitude.
- Keep terrain clearance, bank measurement, and health recovery in browser-safe flight-rules.ts with regression tests so simulation and tests share the same rules.
- Select only English device voices through voice-rules.ts; browser speech cannot guarantee studio voice quality or a Web Audio radio filter.
- Development verification uses ?mission=N and window.__game.state / sim(seconds); the scene exposes data-scene-ready, and mission shortcuts are disabled in production.
