/**
 * GPU identification from the WebGL renderer string (WEBGL_debug_renderer_info).
 *
 * Classification is by GPU *model and core count*, never by chipset marketing name: two SoCs with the same
 * GPU behave alike, and the same "Dimensity" badge spans very different GPUs (7200 = Mali-G610 MC4,
 * 7300 = Mali-G615 MC2, 8000/8100 = G610 MC6, 9000 = G710 MC10). Where the renderer string omits the core
 * count, the most common configuration for that model is assumed and flagged as such.
 */
export type GpuFamily =
  | "adreno"
  | "mali"
  | "immortalis"
  | "powervr"
  | "xclipse"
  | "apple"
  | "desktop"
  | "software"
  | "unknown";
export type PerfClass = "very_low" | "low" | "medium" | "high";

export interface GpuInfo {
  family: GpuFamily;
  /** e.g. "Adreno 740", "Mali-G615 MC2", "PowerVR BXM-8-256" */
  name: string;
  model: number | null;
  cores: number | null;
  coresAssumed: boolean;
  /** relative throughput units (Mali-G610 core ≈ 1.0) */
  units: number;
  perfClass: PerfClass;
  /** sensible frame-rate target before the benchmark refines it */
  fpsTarget: 30 | 45 | 60;
  /** human-readable class, e.g. "Adreno 7xx — upper high-end" */
  classLabel: string;
  /** typical SoCs, informational only */
  socHint: string;
}

// Mali: per-core throughput relative to a Mali-G610 core, and the common core count for each model
const MALI: Record<string, { perCore: number; cores: number; soc: string }> = {
  G925: { perCore: 1.55, cores: 12, soc: "Dimensity 9400" },
  G720: { perCore: 1.35, cores: 12, soc: "Dimensity 9300" },
  G715: { perCore: 1.2, cores: 11, soc: "Dimensity 9200" },
  G710: { perCore: 1.1, cores: 10, soc: "Dimensity 9000 / 9000+" },
  G625: { perCore: 1.1, cores: 4, soc: "Dimensity 7400 / 7350" },
  G615: { perCore: 1.05, cores: 2, soc: "Dimensity 7300 (MC2) / 8300 (MC6)" },
  G610: { perCore: 1.0, cores: 4, soc: "Dimensity 7200 / 7050 (MC4), 8000 / 8100 / 8200 (MC6)" },
  G78: { perCore: 0.85, cores: 9, soc: "Dimensity 1200 / Exynos 2100" },
  G77: { perCore: 0.72, cores: 9, soc: "Dimensity 1000 / 820" },
  G76: { perCore: 0.6, cores: 4, soc: "Helio G90 / Kirin 980" },
  G68: { perCore: 0.8, cores: 4, soc: "Dimensity 1080 / 6080 / Exynos 1280" },
  G57: {
    perCore: 0.55,
    cores: 2,
    soc: "Dimensity 700 / 810 / 6100+ / Helio G99 (MC2), 720 / 800U (MC3)",
  },
  G52: { perCore: 0.42, cores: 2, soc: "Helio G85 / G88 / G96" },
  G51: { perCore: 0.3, cores: 4, soc: "Exynos 7885 / Kirin 710-class" },
  G31: { perCore: 0.2, cores: 2, soc: "Entry Mali" },
};

function bandFromUnits(u: number): PerfClass {
  if (u >= 5.5) return "high";
  if (u >= 2.0) return "medium";
  if (u >= 1.0) return "low";
  return "very_low";
}

function fpsFor(cls: PerfClass, u: number): 30 | 45 | 60 {
  if (cls === "high") return 60;
  if (cls === "medium") return u >= 3.5 ? 60 : 45;
  if (cls === "low") return 45;
  return 30;
}

/** Adreno model → throughput units (calibrated against Mali-G610 MC4 ≈ 4). */
function adrenoUnits(n: number): { units: number; label: string; soc: string } {
  if (n >= 800) {
    // Adreno 8xx: 830/840 flagship (8 Elite), 810/825 upper-mid (7s Gen 3 / 8s Gen 4)
    if (n >= 830)
      return { units: 16, label: "Adreno 8xx — flagship", soc: "Snapdragon 8 Elite class" };
    if (n >= 825)
      return { units: 9, label: "Adreno 8xx — high-end", soc: "Snapdragon 8s Gen 4 class" };
    return {
      units: 4.6,
      label: "Adreno 8xx — upper mid-range",
      soc: "Snapdragon 7s Gen 3 / 7 Gen 4 class",
    };
  }
  if (n >= 700) {
    if (n >= 750) return { units: 13, label: "Adreno 7xx — flagship", soc: "Snapdragon 8 Gen 3" };
    if (n >= 740) return { units: 11, label: "Adreno 7xx — flagship", soc: "Snapdragon 8 Gen 2" };
    if (n >= 730)
      return { units: 8, label: "Adreno 7xx — high-end", soc: "Snapdragon 8 Gen 1 / 8+ Gen 1" };
    if (n >= 720)
      return {
        units: 6,
        label: "Adreno 7xx — upper mid-range",
        soc: "Snapdragon 7+ Gen 2 / 7+ Gen 3 / 7 Gen 3",
      };
    if (n >= 710)
      return {
        units: 3.2,
        label: "Adreno 7xx — mid-range",
        soc: "Snapdragon 7s Gen 2 / 6 Gen 3 class",
      };
    return { units: 1.8, label: "Adreno 7xx — entry", soc: "Snapdragon 4/6-series (Adreno 702)" };
  }
  if (n >= 600) {
    if (n >= 660)
      return { units: 6.5, label: "Adreno 6xx — former flagship", soc: "Snapdragon 888" };
    if (n >= 650)
      return { units: 5.8, label: "Adreno 6xx — former flagship", soc: "Snapdragon 865 / 870" };
    if (n >= 642)
      return {
        units: 3.8,
        label: "Adreno 6xx — upper mid-range",
        soc: "Snapdragon 778G / 782G / 7 Gen 1",
      };
    if (n >= 640)
      return { units: 4.6, label: "Adreno 6xx — former flagship", soc: "Snapdragon 855 / 860" };
    if (n >= 630)
      return { units: 3.2, label: "Adreno 6xx — older high-end", soc: "Snapdragon 845" };
    if (n >= 618)
      return {
        units: 2.0,
        label: "Adreno 6xx — mid-range",
        soc: "Snapdragon 720G / 730G / 732G / 480 / 695",
      };
    if (n >= 616)
      return { units: 1.6, label: "Adreno 6xx — mid-range", soc: "Snapdragon 710 / 712" };
    return {
      units: 1.1,
      label: "Adreno 6xx — entry",
      soc: "Snapdragon 662 / 665 / 680 / 6s Gen 1 / 4 Gen 2",
    };
  }
  if (n >= 500)
    return {
      units: n >= 540 ? 1.6 : 0.6,
      label: "Adreno 5xx — legacy",
      soc: "Snapdragon 4xx / 6xx (2016–2018)",
    };
  return { units: 0.3, label: "Adreno (legacy)", soc: "Legacy Snapdragon" };
}

/** Pure: parse and classify a WebGL renderer string. */
export function classifyGpu(rendererRaw: string): GpuInfo {
  const r = (rendererRaw || "")
    .replace(/\(tm\)|™|\(r\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const unknown: GpuInfo = {
    family: "unknown",
    name: r || "Unknown GPU",
    model: null,
    cores: null,
    coresAssumed: false,
    units: 3,
    perfClass: "medium",
    fpsTarget: 45,
    classLabel: "Unknown GPU",
    socHint: "",
  };

  if (/swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(r)) {
    return {
      ...unknown,
      family: "software",
      name: "Software renderer",
      units: 0.1,
      perfClass: "very_low",
      fpsTarget: 30,
      classLabel: "Software WebGL (no GPU acceleration)",
    };
  }

  const adreno = r.match(/adreno\s*(\d{3})/i);
  if (adreno) {
    const n = Number(adreno[1]);
    const a = adrenoUnits(n);
    const cls = bandFromUnits(a.units);
    // entry Adreno 610/612/613 expose desktop-like WebGL limits; the class caps them at Low regardless
    return {
      family: "adreno",
      name: `Adreno ${n}`,
      model: n,
      cores: null,
      coresAssumed: false,
      units: a.units,
      perfClass: cls,
      fpsTarget: fpsFor(cls, a.units),
      classLabel: a.label,
      socHint: a.soc,
    };
  }

  const mali = r.match(/(immortalis|mali)[-\s]?g(\d{2,3})(?:[^\d]*?mc\s?(\d{1,2}))?/i);
  if (mali) {
    const fam = mali[1]!.toLowerCase() === "immortalis" ? "immortalis" : "mali";
    const key = `G${mali[2]}`;
    const spec = MALI[key];
    const coresParsed = mali[3] ? Number(mali[3]) : null;
    const cores = coresParsed ?? spec?.cores ?? 4;
    const perCore = spec?.perCore ?? (Number(mali[2]) >= 600 ? 1.0 : 0.5);
    const units = perCore * cores;
    let cls = bandFromUnits(units);
    // Valhall 4th-gen+ (G610/G615/G625) with 2–4 cores: Medium is the right start (45–60 FPS); the benchmark confirms it
    if (Number(mali[2]) >= 610 && Number(mali[2]) < 700 && cores >= 2 && cores <= 4) cls = "medium";
    const name = `${fam === "immortalis" ? "Immortalis" : "Mali"}-${key}${cores ? ` MC${cores}` : ""}`;
    const gen =
      Number(mali[2]) >= 700
        ? "flagship"
        : Number(mali[2]) >= 610
          ? "Valhall 4th gen"
          : Number(mali[2]) >= 57
            ? "Valhall"
            : "Bifrost";
    return {
      family: fam,
      name,
      model: Number(mali[2]),
      cores,
      coresAssumed: coresParsed === null,
      units,
      perfClass: cls,
      fpsTarget: fpsFor(cls, units),
      classLabel: `${key} ${gen}, ${cores} core${cores === 1 ? "" : "s"}${coresParsed === null ? " (assumed)" : ""}`,
      socHint: spec?.soc ?? "",
    };
  }
  if (/mali-t|mali-4\d\d/i.test(r)) {
    return {
      ...unknown,
      family: "mali",
      name: r.match(/mali-[t\d]+\d*/i)?.[0] ?? "Mali (legacy)",
      units: 0.25,
      perfClass: "very_low",
      fpsTarget: 30,
      classLabel: "Legacy Mali (Midgard/Utgard)",
    };
  }

  if (/xclipse\s*(\d+)/i.test(r)) {
    const n = Number(r.match(/xclipse\s*(\d+)/i)![1]);
    const units = n >= 940 ? 12 : n >= 920 ? 9 : n >= 530 ? 3.5 : 2.5;
    const cls = bandFromUnits(units);
    return {
      ...unknown,
      family: "xclipse",
      name: `Xclipse ${n}`,
      model: n,
      units,
      perfClass: cls,
      fpsTarget: fpsFor(cls, units),
      classLabel: `Samsung Xclipse (RDNA) ${n}`,
    };
  }

  if (/powervr|img\s|imagination|\b(bxm|bxe|dxt|cxt)-?\d/i.test(r)) {
    let units = 0.6,
      label = "PowerVR Rogue (entry)",
      cls: PerfClass = "very_low";
    const name =
      r.match(
        /(powervr\s*)?(ge\d{4}|gm\d{4}|gx\d{4}|bxm-[\d-]+|bxe-[\d-]+|cxt-[\d-]+|dxt-[\d-]+|rogue\s*\w*)/i,
      )?.[0] ?? "PowerVR";
    if (/dxt/i.test(r)) {
      units = 10;
      label = "PowerVR D-Series (DXT) — high-end";
    } else if (/cxt/i.test(r)) {
      units = 5;
      label = "PowerVR C-Series (CXT) — upper mid-range";
    } else if (/bxm-8-256|bxm/i.test(r)) {
      units = 1.6;
      label = "PowerVR B-Series (BXM) — mid-range";
    } else if (/bxe/i.test(r)) {
      units = 0.9;
      label = "PowerVR B-Series (BXE) — entry";
    } else if (/gm9446|gm\d{4}/i.test(r)) {
      units = 1.2;
      label = "PowerVR Series 9XM — lower mid-range";
    } else if (/gx6|gt7|g6\d{3}/i.test(r)) {
      units = 0.8;
      label = "PowerVR Series 6/7 — legacy";
    } else if (/ge8\d{3}/i.test(r)) {
      units = 0.45;
      label = "PowerVR Series 8XE (GE8xxx) — entry";
    }
    cls = bandFromUnits(units);
    return {
      ...unknown,
      family: "powervr",
      name: /powervr/i.test(name) ? name : `PowerVR ${name}`,
      units,
      perfClass: cls,
      fpsTarget: fpsFor(cls, units),
      classLabel: label,
      socHint: /ge83/i.test(r)
        ? "Helio G35 / G37 / P35"
        : /bxm/i.test(r)
          ? "Dimensity 930 / Helio G-series"
          : "",
    };
  }

  if (/apple/i.test(r)) {
    return {
      ...unknown,
      family: "apple",
      name: r.match(/apple\s*[\w\d ]*/i)?.[0]?.trim() || "Apple GPU",
      units: 10,
      perfClass: "high",
      fpsTarget: 60,
      classLabel: "Apple GPU",
    };
  }
  if (/nvidia|geforce|rtx|gtx|quadro|radeon|amd|intel|iris|uhd graphics|arc\s/i.test(r)) {
    const weak = /intel.*(hd|uhd) graphics|hd graphics \d{3,4}/i.test(r) && !/iris|arc/i.test(r);
    const units = weak ? 4 : 14;
    const cls = bandFromUnits(units);
    return {
      ...unknown,
      family: "desktop",
      name: r
        .replace(/^ANGLE \(|\)$/g, "")
        .split(",")
        .slice(0, 2)
        .join(",")
        .trim(),
      units,
      perfClass: cls,
      fpsTarget: 60,
      classLabel: weak ? "Desktop integrated GPU" : "Desktop GPU",
    };
  }
  return unknown;
}

export const PERF_CLASS_LABEL: Record<PerfClass, string> = {
  very_low: "Entry (Class D)",
  low: "Budget (Class C)",
  medium: "Mid-range (Class B)",
  high: "High-end (Class A)",
};
