/**
 * Full-screen editor for the touch controls: drag any control to move it, pick it to resize or
 * hide it, set overall opacity. Saved on the device and used by the in-game HUD right away.
 */
import { useRef, useState } from "react";
import {
  CONTROL_IDS,
  CONTROL_LABELS,
  CONTROL_SIZE,
  SCALE_RANGE,
  defaultLayout,
  getControlLayout,
  minimalLayout,
  saveControlLayout,
  type ControlId,
  type ControlLayout,
} from "./controls-layout";
import { sfx } from "./audio";

const clone = (l: ControlLayout): ControlLayout => JSON.parse(JSON.stringify(l)) as ControlLayout;
const locked = (id: ControlId) => id === "joystick" || id === "gun";

function Replica({ id, layout }: { id: ControlId; layout: ControlLayout }) {
  const it = layout.items[id];
  if (id === "joystick") {
    const d = CONTROL_SIZE.joystick * it.scale;
    return (
      <div className="joy-base ctl-edit-joy" style={{ width: d, height: d }}>
        <div className="joy-knob" style={{ width: 52 * it.scale, height: 52 * it.scale }} />
      </div>
    );
  }
  if (id === "throttle")
    return (
      <div className="throttle ctl-edit-thr">
        <div className="throttle-ab" />
        <div className="throttle-fill" style={{ height: "60%" }} />
        <span className="throttle-label">THR</span>
      </div>
    );
  const d = CONTROL_SIZE[id];
  const cls =
    id === "gun"
      ? "gun"
      : id === "missile"
        ? "msl"
        : id === "psm" || id === "cobra" || id === "brake"
          ? "maneuver"
          : "";
  return (
    <div
      className={`hud-btn ${cls} ctl-edit-btn`}
      style={{ width: d, height: d, fontSize: Math.max(9, Math.round(d * 0.18)) }}
    >
      {CONTROL_LABELS[id]}
    </div>
  );
}

export function ControlLayoutEditor({ onClose }: { onClose: (saved: boolean) => void }) {
  const [layout, setLayout] = useState<ControlLayout>(() => clone(getControlLayout()));
  const [sel, setSel] = useState<ControlId>("gun");
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: ControlId; pid: number; dx: number; dy: number } | null>(null);

  const patch = (id: ControlId, p: Partial<ControlLayout["items"][ControlId]>) =>
    setLayout((l) => ({ ...l, items: { ...l.items, [id]: { ...l.items[id], ...p } } }));

  const toPct = (cx: number, cy: number) => {
    const r = stage.current?.getBoundingClientRect();
    if (!r) return { x: 50, y: 50 };
    return { x: ((cx - r.left) / r.width) * 100, y: ((cy - r.top) / r.height) * 100 };
  };

  const onDown = (id: ControlId) => (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSel(id);
    const p = toPct(e.clientX, e.clientY);
    drag.current = {
      id,
      pid: e.pointerId,
      dx: layout.items[id].x - p.x,
      dy: layout.items[id].y - p.y,
    };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.pid !== e.pointerId) return;
    const p = toPct(e.clientX, e.clientY);
    patch(d.id, {
      x: Math.max(2, Math.min(98, p.x + d.dx)),
      y: Math.max(4, Math.min(96, p.y + d.dy)),
    });
  };
  const onUp = (e: React.PointerEvent) => {
    if (drag.current?.pid === e.pointerId) drag.current = null;
  };

  const it = layout.items[sel];
  const step = (k: number) =>
    patch(sel, {
      scale:
        Math.round(Math.max(SCALE_RANGE.min, Math.min(SCALE_RANGE.max, it.scale + k)) * 100) / 100,
    });

  return (
    <div className="ctl-editor" role="dialog" aria-label="Customize controls">
      <div
        ref={stage}
        className="ctl-edit-stage"
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        <div className="ctl-edit-grid" />
        {CONTROL_IDS.map((id) => {
          const c = layout.items[id];
          const tf =
            id === "joystick" ? "translate(-50%, -50%)" : `translate(-50%, -50%) scale(${c.scale})`;
          return (
            <div
              key={id}
              className={`ctl-slot ctl-edit-item ${sel === id ? "sel" : ""} ${c.visible ? "" : "off"}`}
              style={{
                left: `${c.x}%`,
                top: `${c.y}%`,
                transform: tf,
                opacity: c.visible ? layout.opacity : 0.3,
              }}
              onPointerDown={onDown(id)}
            >
              <Replica id={id} layout={layout} />
            </div>
          );
        })}
      </div>

      <div className="ctl-edit-bar">
        <div className="ctl-edit-row">
          <b className="ctl-edit-name">{CONTROL_LABELS[sel]}</b>
          <button
            type="button"
            className="mil-chip"
            onClick={() => step(-0.1)}
            aria-label="Smaller"
          >
            −
          </button>
          <input
            type="range"
            min={SCALE_RANGE.min}
            max={SCALE_RANGE.max}
            step={0.05}
            value={it.scale}
            onChange={(e) => patch(sel, { scale: +e.target.value })}
            aria-label="Size"
          />
          <button type="button" className="mil-chip" onClick={() => step(0.1)} aria-label="Bigger">
            +
          </button>
          <span className="ctl-edit-val">{Math.round(it.scale * 100)}%</span>
          <button
            type="button"
            className={`mil-chip ${it.visible ? "on" : ""}`}
            disabled={locked(sel)}
            onClick={() => patch(sel, { visible: !it.visible })}
            title={locked(sel) ? "Always shown" : undefined}
          >
            {it.visible ? "Shown" : "Hidden"}
          </button>
        </div>
        <div className="ctl-edit-row">
          <span className="ctl-edit-val">Opacity</span>
          <input
            type="range"
            min={0.25}
            max={1}
            step={0.05}
            value={layout.opacity}
            onChange={(e) => setLayout((l) => ({ ...l, opacity: +e.target.value }))}
            aria-label="Opacity"
          />
          <span className="ctl-edit-val">{Math.round(layout.opacity * 100)}%</span>
          <button type="button" className="mil-chip" onClick={() => setLayout(defaultLayout())}>
            Default
          </button>
          <button type="button" className="mil-chip" onClick={() => setLayout(minimalLayout())}>
            Simple
          </button>
          <button
            type="button"
            className="mil-chip"
            onClick={() => {
              sfx.click();
              onClose(false);
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="mil-chip on"
            onClick={() => {
              sfx.click();
              saveControlLayout(layout);
              onClose(true);
            }}
          >
            Save
          </button>
        </div>
        <small className="ctl-edit-hint">
          Drag a control to move it · pick it to resize or hide
        </small>
      </div>
    </div>
  );
}
