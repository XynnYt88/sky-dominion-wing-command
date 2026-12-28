import gsap from "gsap";
import { useLayoutEffect, type RefObject } from "react";

/** One timing language for every menu animation. */
export const MOTION = {
  fast: 0.16,
  base: 0.32,
  slow: 0.5,
  stagger: 0.06,
  ease: "power3.out",
  easeIn: "power2.in",
} as const;

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * Hover / press feedback through event delegation on one container: one listener set
 * per menu, tweens only on interaction (nothing loops in the background).
 */
export function useButtonFx(
  root: RefObject<HTMLElement | null>,
  selector = ".mil-btn, .set-chip, .set-tab",
) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const pick = (e: Event) => {
      const t = (e.target as HTMLElement | null)?.closest?.(selector) as HTMLElement | null;
      return t && el.contains(t) && !(t as HTMLButtonElement).disabled ? t : null;
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const t = pick(e);
      if (t)
        gsap.to(t, { scale: 1.025, duration: MOTION.fast, ease: MOTION.ease, overwrite: "auto" });
    };
    const out = (e: PointerEvent) => {
      const t = pick(e);
      if (t) gsap.to(t, { scale: 1, duration: MOTION.fast, ease: MOTION.ease, overwrite: "auto" });
    };
    const down = (e: PointerEvent) => {
      const t = pick(e);
      if (t) gsap.to(t, { scale: 0.96, duration: 0.08, ease: "power1.out", overwrite: "auto" });
    };
    const up = (e: PointerEvent) => {
      const t = pick(e);
      if (t)
        gsap.to(t, {
          scale: e.pointerType === "touch" ? 1 : 1.025,
          duration: 0.22,
          ease: "back.out(2.2)",
          overwrite: "auto",
        });
    };
    el.addEventListener("pointerover", over);
    el.addEventListener("pointerout", out);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", out);
    return () => {
      el.removeEventListener("pointerover", over);
      el.removeEventListener("pointerout", out);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", out);
    };
  }, [root, selector]);
}

/** Panel entrance: fade + slide, then its buttons stagger in. Runs once per mount. */
export function useEnter(
  root: RefObject<HTMLElement | null>,
  opts: { from?: "left" | "up" | "scale"; items?: string; delay?: number } = {},
) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    if (reduced()) {
      gsap.set(el, { autoAlpha: 1 });
      return;
    }
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ delay: opts.delay ?? 0, defaults: { ease: MOTION.ease } });
      const from =
        opts.from === "left"
          ? { x: -40 }
          : opts.from === "scale"
            ? { scale: 0.94, y: 10 }
            : { y: 18 };
      tl.fromTo(
        el,
        { autoAlpha: 0, ...from },
        { autoAlpha: 1, x: 0, y: 0, scale: 1, duration: MOTION.base, clearProps: "transform" },
      );
      if (opts.items) {
        const items = el.querySelectorAll(opts.items);
        if (items.length)
          tl.fromTo(
            items,
            { autoAlpha: 0, x: -24 },
            {
              autoAlpha: 1,
              x: 0,
              duration: MOTION.base,
              stagger: MOTION.stagger,
              clearProps: "transform,opacity,visibility",
            },
            "-=0.16",
          );
      }
    }, el);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Exit animation, then the callback (screen change / panel swap). */
export function animateOut(
  el: HTMLElement | null,
  done: () => void,
  to: "left" | "down" | "scale" = "down",
) {
  if (!el || reduced()) {
    done();
    return;
  }
  const vars = to === "left" ? { x: -40 } : to === "scale" ? { scale: 0.95 } : { y: 14 };
  gsap.to(el, {
    autoAlpha: 0,
    ...vars,
    duration: MOTION.fast + 0.04,
    ease: MOTION.easeIn,
    overwrite: "auto",
    onComplete: done,
  });
}
