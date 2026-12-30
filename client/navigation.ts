import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { clamp } from "./dsp";
import type { Span } from "./plot";

// Keep the time under the pointer fixed, including when several events arrive in one frame.
function anchoredZoom(view: Span | null, span: number, anchor: number, factor: number): Span | null {
  const [lo, hi] = view ?? [0, span];
  const length = hi - lo;
  const next = clamp(length * factor, Math.min(length, 0.001), span);
  if (next >= span - 1e-10) return null;
  if (next === length) return view;
  const start = clamp(lo + (length - next) * anchor, 0, span - next);
  return [start, start + next];
}

function surface(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLElement>(".ss-plot, .ss-ruler") : null;
}

export function usePlotNavigation(span: number, setZoom: Dispatch<SetStateAction<Span | null>>) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const app = root.current!;
    if (!span) return;
    // The ruler and each channel use the same time extent. A shared CSS coordinate
    // updates the vertical guides without rerendering the other tracks.
    function locate(e: { target: EventTarget | null; clientX: number }) {
      const rect = surface(e.target)?.getBoundingClientRect();
      if (!rect?.width || !Number.isFinite(e.clientX)) return;
      const fraction = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      app.style.setProperty("--ss-hover", fraction * 100 + "%");
      return fraction;
    }
    function hide() {
      app.style.removeProperty("--ss-hover");
    }
    function leave(e: PointerEvent) {
      if (surface(e.target) && !surface(e.relatedTarget)) hide();
    }
    let frame = 0;
    const pending: { anchor: number; factor: number }[] = [];
    function queue(anchor: number, factor: number) {
      pending.push({ anchor, factor });
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const batch = pending.splice(0);
        setZoom((prev) =>
          batch.reduce<Span | null>(
            (v, event) => anchoredZoom(v, span, event.anchor, event.factor),
            prev,
          ),
        );
      });
    }
    let pinch: { anchor: number; scale: number } | undefined;
    function wheel(e: WheelEvent) {
      if (!(e.ctrlKey || e.metaKey) || !e.deltaY) return;
      const anchor = locate(e);
      if (anchor === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      if (pinch) return;
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 180 : 1;
      queue(anchor, Math.exp(clamp(e.deltaY * unit, -180, 180) * 0.004));
    }
    // WebKit exposes trackpad pinches as cumulative scale gestures. Chromium
    // and Firefox send Ctrl-wheel events, including on macOS.
    function gesture(e: Event) {
      const event = e as Event & { clientX: number; scale: number };
      if (e.type === "gesturestart") {
        const anchor = locate(event);
        if (anchor === undefined) return;
        pinch = { anchor, scale: 1 };
      }
      if (!pinch) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.type === "gestureend") {
        pinch = undefined;
        return;
      }
      if (Number.isFinite(event.scale) && event.scale > 0 && event.scale !== pinch.scale) {
        queue(pinch.anchor, pinch.scale / event.scale);
        pinch.scale = event.scale;
      }
    }
    const gestures = ["gesturestart", "gesturechange", "gestureend"];
    const blur = () => {
      pinch = undefined;
      hide();
    };
    app.addEventListener("pointermove", locate);
    app.addEventListener("pointerover", locate);
    app.addEventListener("pointerout", leave);
    app.addEventListener("pointercancel", hide);
    app.addEventListener("pointerleave", hide);
    app.addEventListener("wheel", wheel, { passive: false });
    for (const name of gestures) app.addEventListener(name, gesture, { passive: false });
    window.addEventListener("blur", blur);
    return () => {
      cancelAnimationFrame(frame);
      hide();
      app.removeEventListener("pointermove", locate);
      app.removeEventListener("pointerover", locate);
      app.removeEventListener("pointerout", leave);
      app.removeEventListener("pointercancel", hide);
      app.removeEventListener("pointerleave", hide);
      app.removeEventListener("wheel", wheel);
      for (const name of gestures) app.removeEventListener(name, gesture);
      window.removeEventListener("blur", blur);
    };
  }, [span, setZoom]);
  return root;
}
