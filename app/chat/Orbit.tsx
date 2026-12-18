import { memo, useEffect, useId, useRef } from "react";
import type { ReadingProgress } from "../../lib/reading-progress";
import styles from "./chat.module.css";

// Decorative motion only. No planetary positions are inferred from the illustration.
type OrbitStage = "idle" | "preparing" | ReadingProgress["stage"];
export const Orbit = memo(function Orbit({ stage = "idle", profileStep }: {
  stage?: OrbitStage; profileStep?: "date" | "time" | "place" | "review";
}) {
  const moving = stage !== "idle";
  const id = useId();
  const moon = useRef<SVGGElement>(null);
  const satellite = useRef<SVGCircleElement>(null);

  useEffect(() => {
    if (!moving) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    let frame = 0;
    function update(now: number) {
      const elapsed = (now - start) / 1000;
      const outer = 5.26 + elapsed * 1.14;
      const inner = 1 - elapsed * 1.66;
      // Freeze on the actual arc when the response arrives, without snapping back.
      moon.current?.setAttribute("transform", `translate(${133 * Math.cos(outer)} ${40 * Math.sin(outer)})`);
      satellite.current?.setAttribute("transform", `translate(${83 * Math.cos(inner)} ${18 * Math.sin(inner)})`);
      frame = requestAnimationFrame(update);
    }
    function sync() {
      cancelAnimationFrame(frame);
      if (!motion.matches) frame = requestAnimationFrame(update);
    }
    sync();
    motion.addEventListener("change", sync);
    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", sync);
    };
  }, [moving]);
  return <svg className={styles.orbit} data-moving={moving} data-stage={stage} data-profile={profileStep} viewBox="0 0 300 160" aria-hidden="true">
    <defs>
      <radialGradient id={id + "sun"} cx=".28" cy=".23" r=".86">
        <stop stopColor="#ffa55b"/><stop offset=".57" stopColor="#ee6819"/><stop offset="1" stopColor="#b6310a"/>
      </radialGradient>
      <linearGradient id={id + "moon"} x2=".94" y2=".28">
        <stop stopColor="#a79b89"/><stop offset=".47" stopColor="#fff7e6"/>
        <stop offset=".52" stopColor="#332b24"/><stop offset="1" stopColor="#14110f"/>
      </linearGradient>
      <filter id={id + "grain"} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="3" stitchTiles="stitch"/>
        <feComposite in2="SourceGraphic" operator="in"/>
      </filter>
    </defs>
    <g transform="translate(150 80)">
      <g fill="none" stroke="currentColor" strokeWidth=".55">
        <g className={styles.outerOrbit} transform="rotate(-16)">
          <ellipse rx="133" ry="40" pathLength="1"/>
          <path d="M-38 -34v-9m4 8v-9m4 8v-9M66 31v8m4-9v8m4-9v8M-105 21v8m-4-10v8"/>
        </g>
        <ellipse className={styles.innerOrbit} transform="rotate(-6)" rx="83" ry="18" pathLength="1"/>
        <ellipse className={styles.dottedOrbit} transform="rotate(-34)" rx="106" ry="50" strokeDasharray=".3 4" strokeLinecap="round" strokeWidth="1"/>
      </g>
      <g className={styles.dial} fill="none" stroke="var(--copper)">
        <g className={styles.scale}>
          <circle r="45" pathLength="60" strokeWidth="2" strokeDasharray=".15 .85" />
          <circle r="46" pathLength="60" strokeWidth="6" strokeDasharray=".25 4.75" />
        </g>
        <circle className={styles.arc} r="38" pathLength="100" strokeWidth="1.4"
          strokeLinecap="round" strokeDasharray="23 6 2 69" />
      </g>
      <g className={styles.sun}>
        <circle r="30" fill={`url(#${id}sun)`}/>
        <circle r="30" filter={`url(#${id}grain)`} opacity=".62"/>
      </g>
      <g className={styles.outerOrbit} transform="rotate(-16)">
        <g ref={moon} transform="translate(69 -34)">
          <circle r="12" fill={`url(#${id}moon)`} stroke="currentColor" strokeWidth=".35"/>
          <circle r="12" filter={`url(#${id}grain)`} opacity=".38"/>
        </g>
      </g>
      <circle className={styles.outerOrbit} cx="-117" cy="16" r="2.5"/>
      <g className={styles.innerOrbit} transform="rotate(-6)"><circle ref={satellite} transform="translate(45 15)" r="2.5"/></g>
      <path className={styles.star} d="M-57 -70q.7 10 10 10-9.3.6-10 10-.5-9.4-10-10 9.5-.4 10-10M99 31q.5 5 5 5-4.5.5-5 5-.5-4.5-5-5 4.5-.5 5-5"/>
    </g>
  </svg>;
});

export function BasisIcon() {
  return <svg width="26" height="20" viewBox="0 0 26 20" aria-hidden="true">
    <ellipse cx="13" cy="10" rx="12" ry="5" transform="rotate(-26 13 10)" fill="none" stroke="currentColor"/>
    <circle cx="20" cy="3" r="2" fill="currentColor"/><circle cx="9" cy="16.5" r="1.7" fill="currentColor"/>
  </svg>;
}
