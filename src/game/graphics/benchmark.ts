import * as THREE from "three";
import type { DeviceCapabilities, GraphicsPresetId } from "./types";
import type { PerfClass } from "./gpuClassify";

/**
 * Short (≈4 s) 3D performance test run on first launch and after a significant update.
 * It renders a controlled scene with the same kinds of load the game has — displaced terrain, a few thousand
 * instanced trees, shadowed aircraft, additive particles, fog — measures average / 1 %-low FPS and frame
 * stability, times a CPU workload shaped like the simulation, and turns that into a preset + FPS target.
 * Results are stored per device fingerprint so it does not run again unless the device, GPU driver string
 * or BENCH_VERSION changes, or the player presses "Redetect Performance".
 */
export const BENCH_VERSION = 2;
const KEY = "sd_perf_benchmark";

export type BenchPreset = Exclude<GraphicsPresetId, "custom" | "ultra">;

export interface BenchmarkResult {
  version: number;
  fingerprint: string;
  at: number;
  avgFps: number;
  minFps: number;
  /** 1 - coefficient of variation of frame time (1 = perfectly even) */
  stability: number;
  frames: number;
  /** ms per simulated-AI batch (lower is faster) */
  cpuMs: number;
  gpuScore: number;
  cpuScore: number;
  bound: "gpu" | "cpu" | "balanced";
  perfClass: PerfClass;
  preset: BenchPreset;
  fps: 30 | 45 | 60;
  gpuName: string;
}

export function deviceFingerprint(caps: DeviceCapabilities): string {
  return [
    caps.renderer,
    caps.vendor,
    caps.cpuCores,
    caps.memoryGb ?? "?",
    Math.round(caps.screenWidth * caps.devicePixelRatio),
    Math.round(caps.screenHeight * caps.devicePixelRatio),
  ].join("|");
}

export function loadBenchmark(caps: DeviceCapabilities): BenchmarkResult | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, BenchmarkResult>;
    const r = all[deviceFingerprint(caps)];
    return r && r.version === BENCH_VERSION ? r : null;
  } catch {
    return null;
  }
}

export function saveBenchmark(r: BenchmarkResult) {
  if (typeof localStorage === "undefined") return;
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || "{}") as Record<string, BenchmarkResult>;
    all[r.fingerprint] = r;
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // storage full / disabled: the benchmark simply runs again next launch
  }
}

const ORDER: BenchPreset[] = ["very_low", "low", "medium", "high"];

/**
 * Pure (unit-tested): combine the GPU class with measured numbers.
 * The measurement decides; the GPU class bounds it to ±1 step so a vsync-capped or throttled run can't
 * push a Mali-G57 to High or an Adreno 750 to Very Low.
 */
export function recommendFromMeasurements(
  m: { avgFps: number; minFps: number; stability: number; cpuMs: number },
  gpuClass: PerfClass,
  opts: { malismall?: boolean } = {},
): { preset: BenchPreset; fps: 30 | 45 | 60; perfClass: PerfClass } {
  const avg = Math.min(m.avgFps, 62);
  const low = Math.min(m.minFps, 62);
  let measured: BenchPreset;
  if (avg >= 57 && low >= 44 && m.stability >= 0.8) measured = "high";
  else if (avg >= 44 && low >= 30) measured = "medium";
  else if (avg >= 28) measured = "low";
  else measured = "very_low";
  // a slow CPU (simulation-bound) caps at Medium: lower GPU settings won't fix CPU frame time
  if (m.cpuMs > 14 && measured === "high") measured = "medium";
  const g = ORDER.indexOf(gpuClass as BenchPreset);
  let idx = Math.max(g - 1, Math.min(g + 1, ORDER.indexOf(measured)));
  // Mali Valhall-4 with 2–4 cores: Medium @ 45–60 FPS when the measurement supports it
  if (opts.malismall && idx > 2) idx = 2;
  if (opts.malismall && idx === 1 && avg >= 40 && low >= 26) idx = 2;
  const preset = ORDER[Math.max(0, idx)]!;
  let fps: 30 | 45 | 60 = avg >= 57 && low >= 42 ? 60 : avg >= 40 ? 45 : 30;
  if (preset === "medium" && fps === 30) fps = 45;
  if (preset === "very_low") fps = 30;
  return { preset, fps, perfClass: preset };
}

/** Pure CPU probe: steering + matrix math roughly like 60 missiles and 40 AI aircraft for one frame. */
function cpuProbe(): number {
  const v = new THREE.Vector3(),
    d = new THREE.Vector3(),
    t = new THREE.Vector3(),
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion();
  const t0 = performance.now();
  let acc = 0;
  for (let rep = 0; rep < 12; rep++) {
    for (let i = 0; i < 100; i++) {
      v.set(i, i * 0.5, -i);
      t.set(Math.sin(i) * 900, 300, Math.cos(i) * 900);
      d.subVectors(t, v).normalize();
      for (let k = 0; k < 20; k++) {
        d.lerp(t, 0.01).normalize();
        v.addScaledVector(d, 0.2);
        acc += v.distanceToSquared(t);
      }
      m.lookAt(v, t, THREE.Object3D.DEFAULT_UP);
      q.setFromRotationMatrix(m);
      acc += q.w;
    }
  }
  const ms = (performance.now() - t0) / 12;
  return acc === -1 ? 0 : ms * 8; // scaled to "ms per heavy frame"
}

export interface BenchmarkProgress {
  (p: number): void;
}

/** Runs the 3D benchmark on a temporary full-screen canvas. Resolves even if WebGL fails (very_low result). */
export async function runBenchmark(
  caps: DeviceCapabilities,
  onProgress?: BenchmarkProgress,
  durationMs = 3800,
): Promise<BenchmarkResult> {
  const fingerprint = deviceFingerprint(caps);
  const base = {
    version: BENCH_VERSION,
    fingerprint,
    at: Date.now(),
    gpuName: caps.gpu?.name ?? caps.renderer,
  };
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    zIndex: "9998",
    pointerEvents: "none",
    opacity: "0.35",
  });
  document.body.appendChild(canvas);
  let renderer: THREE.WebGLRenderer | null = null;
  const disposables: { dispose(): void }[] = [];
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    const w = window.innerWidth,
      h = window.innerHeight;
    // fixed ~0.9 MP load so results are comparable across screen densities
    const ratio = Math.max(0.5, Math.min(2, Math.sqrt(900000 / Math.max(1, w * h))));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#9cc3e6");
    scene.fog = new THREE.FogExp2("#9cc3e6", 0.0009);
    const camera = new THREE.PerspectiveCamera(70, w / h, 0.5, 4000);
    scene.add(new THREE.HemisphereLight("#dff0ff", "#4a5a3a", 0.9));
    const sun = new THREE.DirectionalLight("#fff2d6", 2.2);
    sun.position.set(300, 500, 200);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -300, right: 300, top: 300, bottom: -300, far: 1500 });
    scene.add(sun);
    // terrain
    const tg = new THREE.PlaneGeometry(3000, 3000, 160, 160);
    tg.rotateX(-Math.PI / 2);
    const pos = tg.attributes["position"] as THREE.BufferAttribute;
    const hgt = (x: number, z: number) =>
      Math.sin(x * 0.004) * 60 + Math.cos(z * 0.0035) * 50 + Math.sin((x + z) * 0.011) * 14;
    for (let i = 0; i < pos.count; i++) pos.setY(i, hgt(pos.getX(i), pos.getZ(i)));
    tg.computeVertexNormals();
    const tm = new THREE.MeshStandardMaterial({ color: "#5f7d45", roughness: 0.95 });
    const terrain = new THREE.Mesh(tg, tm);
    terrain.receiveShadow = true;
    scene.add(terrain);
    disposables.push(tg, tm);
    // instanced forest (trunk + crown, alpha-tested crown like foliage cards)
    const N = 3200;
    const crownG = new THREE.ConeGeometry(6, 18, 7);
    crownG.translate(0, 16, 0);
    const trunkG = new THREE.CylinderGeometry(0.8, 1.1, 8, 5);
    trunkG.translate(0, 4, 0);
    const crownM = new THREE.MeshStandardMaterial({
      color: "#2f6a35",
      roughness: 0.9,
      alphaTest: 0.5,
      transparent: false,
    });
    const trunkM = new THREE.MeshStandardMaterial({ color: "#5a4030" });
    const crowns = new THREE.InstancedMesh(crownG, crownM, N),
      trunks = new THREE.InstancedMesh(trunkG, trunkM, N);
    const mx = new THREE.Matrix4(),
      qq = new THREE.Quaternion(),
      sc = new THREE.Vector3(),
      p = new THREE.Vector3();
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < N; i++) {
      const x = (rnd() - 0.5) * 2600,
        z = (rnd() - 0.5) * 2600,
        s = 0.7 + rnd() * 0.8;
      p.set(x, hgt(x, z), z);
      qq.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rnd() * 6.28);
      sc.set(s, s, s);
      mx.compose(p, qq, sc);
      crowns.setMatrixAt(i, mx);
      trunks.setMatrixAt(i, mx);
    }
    crowns.castShadow = true;
    scene.add(crowns, trunks);
    disposables.push(crownG, trunkG, crownM, trunkM);
    // aircraft stand-ins with shadows
    const jetG = new THREE.ConeGeometry(2.5, 14, 12);
    jetG.rotateX(Math.PI / 2);
    const jetM = new THREE.MeshStandardMaterial({
      color: "#8b96a4",
      metalness: 0.6,
      roughness: 0.35,
    });
    const jets: THREE.Mesh[] = [];
    for (let i = 0; i < 24; i++) {
      const j = new THREE.Mesh(jetG, jetM);
      j.castShadow = true;
      scene.add(j);
      jets.push(j);
    }
    disposables.push(jetG, jetM);
    // additive particle cloud (smoke / fire)
    const PN = 4000;
    const pg = new THREE.BufferGeometry();
    const parr = new Float32Array(PN * 3);
    for (let i = 0; i < PN; i++) {
      parr[i * 3] = (rnd() - 0.5) * 400;
      parr[i * 3 + 1] = 120 + rnd() * 120;
      parr[i * 3 + 2] = (rnd() - 0.5) * 400;
    }
    pg.setAttribute("position", new THREE.BufferAttribute(parr, 3));
    const pm = new THREE.PointsMaterial({
      color: "#ffb070",
      size: 6,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    scene.add(new THREE.Points(pg, pm));
    disposables.push(pg, pm);

    const times: number[] = [];
    let cpuMs = 0;
    await new Promise<void>((resolve) => {
      const start = performance.now();
      let last = start;
      const warm = 500;
      const frame = (now: number) => {
        const el = now - start;
        const dt = now - last;
        last = now;
        const k = el * 0.00012;
        camera.position.set(Math.sin(k) * 700, 170 + Math.sin(k * 3) * 30, Math.cos(k) * 700);
        camera.lookAt(0, 90, 0);
        for (let i = 0; i < jets.length; i++) {
          const a = k * 3 + i * 0.26;
          jets[i]!.position.set(Math.sin(a) * 240, 160 + (i % 4) * 14, Math.cos(a) * 240);
          jets[i]!.lookAt(Math.sin(a + 0.1) * 240, 160, Math.cos(a + 0.1) * 240);
        }
        renderer!.render(scene, camera);
        if (el > warm) times.push(dt);
        onProgress?.(Math.min(1, el / durationMs));
        if (el < durationMs) requestAnimationFrame(frame);
        else resolve();
      };
      requestAnimationFrame(frame);
    });
    cpuMs = cpuProbe();
    const valid = times.filter((t) => t > 0 && t < 1000);
    const mean = valid.reduce((a, b) => a + b, 0) / Math.max(1, valid.length);
    const sorted = [...valid].sort((a, b) => b - a);
    const p99 = sorted[Math.floor(sorted.length * 0.02)] ?? mean; // 2 % slowest frames
    const sd = Math.sqrt(
      valid.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, valid.length),
    );
    const avgFps = mean > 0 ? 1000 / mean : 0;
    const minFps = p99 > 0 ? 1000 / p99 : 0;
    const stability = Math.max(0, Math.min(1, 1 - sd / Math.max(1, mean)));
    const gpu = caps.gpu;
    const malismall =
      !!gpu &&
      gpu.family === "mali" &&
      (gpu.model ?? 0) >= 610 &&
      (gpu.model ?? 0) < 700 &&
      (gpu.cores ?? 0) >= 2 &&
      (gpu.cores ?? 0) <= 4;
    const rec = recommendFromMeasurements(
      { avgFps, minFps, stability, cpuMs },
      gpu?.perfClass ?? "medium",
      { malismall },
    );
    const gpuScore = Math.round(Math.min(100, (Math.min(avgFps, 62) / 62) * 80 + stability * 20));
    const cpuScore = Math.round(Math.max(0, Math.min(100, 100 - cpuMs * 4)));
    const bound = cpuMs > mean * 0.6 ? "cpu" : cpuMs < mean * 0.25 ? "gpu" : "balanced";
    return {
      ...base,
      avgFps: Math.round(avgFps * 10) / 10,
      minFps: Math.round(minFps * 10) / 10,
      stability: Math.round(stability * 100) / 100,
      frames: valid.length,
      cpuMs: Math.round(cpuMs * 10) / 10,
      gpuScore,
      cpuScore,
      bound,
      perfClass: rec.perfClass,
      preset: rec.preset,
      fps: rec.fps,
    };
  } catch {
    return {
      ...base,
      avgFps: 0,
      minFps: 0,
      stability: 0,
      frames: 0,
      cpuMs: 0,
      gpuScore: 0,
      cpuScore: 0,
      bound: "gpu",
      perfClass: "very_low",
      preset: "very_low",
      fps: 30,
    };
  } finally {
    disposables.forEach((d) => d.dispose());
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss();
    }
    canvas.remove();
  }
}
