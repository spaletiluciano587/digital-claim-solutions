"use client";

import { useEffect, useRef, useState } from "react";
import { ShieldCheck, Radio } from "lucide-react";

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface HubNode {
  lat: number;
  lon: number;
  label: string;
  accent: boolean;
}

interface TrailArc {
  from: number;
  to: number;
  speed: number;
  phase: number;
  lift: number;
}

const HUBS: HubNode[] = [
  { lat: 40.7, lon: -74.0, label: "NYC", accent: true },
  { lat: 51.5, lon: -0.1, label: "LDN", accent: true },
  { lat: 47.3, lon: 8.5, label: "ZRH", accent: true },
  { lat: 1.3, lon: 103.8, label: "SGP", accent: true },
  { lat: 35.6, lon: 139.7, label: "TYO", accent: false },
  { lat: 25.2, lon: 55.3, label: "DXB", accent: true },
  { lat: 37.7, lon: -122.4, label: "SFO", accent: false },
  { lat: -33.8, lon: 151.2, label: "SYD", accent: false },
  { lat: 52.5, lon: 13.4, label: "BER", accent: false },
  { lat: 22.3, lon: 114.2, label: "HKG", accent: true },
  { lat: 41.7, lon: 44.8, label: "TBS", accent: false },
  { lat: -23.5, lon: -46.6, label: "GRU", accent: false },
];

const ARCS: TrailArc[] = [
  { from: 0, to: 1, speed: 0.28, phase: 0.0, lift: 0.28 },
  { from: 1, to: 2, speed: 0.34, phase: 0.22, lift: 0.2 },
  { from: 2, to: 5, speed: 0.26, phase: 0.45, lift: 0.3 },
  { from: 5, to: 3, speed: 0.3, phase: 0.65, lift: 0.28 },
  { from: 3, to: 9, speed: 0.36, phase: 0.12, lift: 0.22 },
  { from: 6, to: 0, speed: 0.31, phase: 0.78, lift: 0.26 },
  { from: 9, to: 4, speed: 0.35, phase: 0.38, lift: 0.22 },
  { from: 1, to: 10, speed: 0.29, phase: 0.54, lift: 0.26 },
  { from: 0, to: 11, speed: 0.24, phase: 0.88, lift: 0.34 },
];

const ORBIT_TOKENS = [
  { symbol: "BTC", angle: 0, radius: 1.32, tiltX: 0.45, tiltZ: -0.22, speed: 0.42 },
  { symbol: "ETH", angle: 2.1, radius: 1.32, tiltX: 0.45, tiltZ: -0.22, speed: 0.42 },
  { symbol: "SOL", angle: 4.2, radius: 1.32, tiltX: 0.45, tiltZ: -0.22, speed: 0.42 },
  { symbol: "TRX", angle: 1.1, radius: 1.44, tiltX: -0.52, tiltZ: 0.3, speed: -0.31 },
  { symbol: "USDT", angle: 4.25, radius: 1.44, tiltX: -0.52, tiltZ: 0.3, speed: -0.31 },
];

function latLonToVec3(latDeg: number, lonDeg: number, radius = 1): Vec3 {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  return {
    x: radius * Math.cos(lat) * Math.sin(lon),
    y: -radius * Math.sin(lat),
    z: radius * Math.cos(lat) * Math.cos(lon),
  };
}

function rotatePoint(p: Vec3, rotY: number, rotX: number): Vec3 {
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const x1 = p.x * cosY + p.z * sinY;
  const z1 = -p.x * sinY + p.z * cosY;

  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);
  const y2 = p.y * cosX - z1 * sinX;
  const z2 = p.y * sinX + z1 * cosX;

  return { x: x1, y: y2, z: z2 };
}

function slerpPoint(a: Vec3, b: Vec3, t: number, lift: number): Vec3 {
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  const z = a.z + (b.z - a.z) * t;
  const len = Math.hypot(x, y, z) || 1;
  const arcScale = 1 + Math.sin(Math.PI * t) * lift;
  return {
    x: (x / len) * arcScale,
    y: (y / len) * arcScale,
    z: (z / len) * arcScale,
  };
}

export function HeroGlobe3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [dragging, setDragging] = useState(false);

  const interactionRef = useRef({
    rotY: 0.65,
    rotX: 0.24,
    velY: 0.0042,
    velX: 0,
    isDragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const hubVecs = HUBS.map((h) => latLonToVec3(h.lat, h.lon, 1));

    // Precompute Fibonacci surface lattice dots for crisp 3D depth
    const surfaceDots: Vec3[] = [];
    const dotCount = 210;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < dotCount; i++) {
      const y = 1 - (i / (dotCount - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      surfaceDots.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
      });
    }

    let rafId = 0;
    let time = 0;

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    function project(p: Vec3, cx: number, cy: number, radius: number) {
      const cameraDist = 3.5;
      const scale = cameraDist / (cameraDist - p.z);
      return {
        x: cx + p.x * radius * scale,
        y: cy + p.y * radius * scale,
        scale,
        z: p.z,
      };
    }

    function drawFrame() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.305;

      const st = interactionRef.current;
      if (!st.isDragging && !reducedMotion) {
        st.rotY += st.velY;
        st.rotX += st.velX;
        st.velY += (0.004 - st.velY) * 0.03;
        st.velX *= 0.92;
        st.rotX = Math.max(-0.85, Math.min(0.85, st.rotX));
      }
      if (!reducedMotion) {
        time += 0.016;
      }

      ctx.clearRect(0, 0, w, h);

      // Outer atmospheric halo behind sphere
      const halo = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.55,
        cx,
        cy,
        radius * 1.55,
      );
      halo.addColorStop(0, "rgba(32, 92, 174, 0.34)");
      halo.addColorStop(0.55, "rgba(245, 154, 26, 0.11)");
      halo.addColorStop(1, "rgba(7, 19, 36, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.55, 0, Math.PI * 2);
      ctx.fill();

      // Helper to render tilted 3D orbital rings (back half then front half)
      function drawOrbitRing(
        orbitRadius: number,
        tiltX: number,
        tiltZ: number,
        front: boolean,
        strokeColor: string,
      ) {
        const steps = 96;
        ctx!.lineWidth = front ? 1.5 : 1;
        ctx!.strokeStyle = strokeColor;
        ctx!.beginPath();
        let started = false;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const x0 = Math.cos(a) * orbitRadius;
          const y0 = 0;
          const z0 = Math.sin(a) * orbitRadius;
          // tilt X
          const y1 = y0 * Math.cos(tiltX) - z0 * Math.sin(tiltX);
          const z1 = y0 * Math.sin(tiltX) + z0 * Math.cos(tiltX);
          // tilt Z
          const x2 = x0 * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
          const y2 = x0 * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);

          const isFront = z1 >= 0;
          if (isFront !== front) {
            started = false;
            continue;
          }
          const proj = project({ x: x2, y: y2, z: z1 }, cx, cy, radius);
          if (!started) {
            ctx!.moveTo(proj.x, proj.y);
            started = true;
          } else {
            ctx!.lineTo(proj.x, proj.y);
          }
        }
        ctx!.stroke();
      }

      // Compute orbiting token positions in 3D space
      const projectedTokens = ORBIT_TOKENS.map((tok) => {
        const a = tok.angle + time * tok.speed;
        const x0 = Math.cos(a) * tok.radius;
        const z0 = Math.sin(a) * tok.radius;
        const y1 = -z0 * Math.sin(tok.tiltX);
        const z1 = z0 * Math.cos(tok.tiltX);
        const x2 = x0 * Math.cos(tok.tiltZ) - y1 * Math.sin(tok.tiltZ);
        const y2 = x0 * Math.sin(tok.tiltZ) + y1 * Math.cos(tok.tiltZ);
        return {
          ...tok,
          proj: project({ x: x2, y: y2, z: z1 }, cx, cy, radius),
        };
      });

      function drawTokenPill(item: (typeof projectedTokens)[number]) {
        const { x, y, scale, z } = item.proj;
        const depthAlpha = Math.max(0.32, Math.min(1, (z + 1.5) / 2.2));
        const pw = 48 * scale * 0.92;
        const ph = 24 * scale * 0.92;
        ctx!.save();
        ctx!.globalAlpha = depthAlpha;
        ctx!.fillStyle = z > 0 ? "rgba(11, 31, 58, 0.92)" : "rgba(11, 31, 58, 0.6)";
        ctx!.strokeStyle =
          z > 0 ? "rgba(245, 154, 26, 0.85)" : "rgba(148, 184, 232, 0.35)";
        ctx!.lineWidth = 1.25;
        ctx!.beginPath();
        ctx!.roundRect(x - pw / 2, y - ph / 2, pw, ph, ph / 2);
        ctx!.fill();
        ctx!.stroke();

        ctx!.fillStyle = z > 0 ? "#ffffff" : "rgba(255,255,255,0.75)";
        ctx!.font = `700 ${Math.round(10.5 * scale)}px ui-monospace, monospace`;
        ctx!.textAlign = "center";
        ctx!.textBaseline = "middle";
        ctx!.fillText(item.symbol, x, y + 0.5);
        ctx!.restore();
      }

      // 1) Back orbital rings + back tokens
      drawOrbitRing(1.32, 0.45, -0.22, false, "rgba(245, 154, 26, 0.2)");
      drawOrbitRing(1.44, -0.52, 0.3, false, "rgba(120, 178, 255, 0.16)");
      projectedTokens
        .filter((t) => t.proj.z < 0)
        .sort((a, b) => a.proj.z - b.proj.z)
        .forEach(drawTokenPill);

      // 2) Core 3D shaded globe sphere
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.32,
        radius * 0.12,
        cx,
        cy,
        radius * 1.06,
      );
      sphereGrad.addColorStop(0, "#2f64a8");
      sphereGrad.addColorStop(0.45, "#133059");
      sphereGrad.addColorStop(0.85, "#091a33");
      sphereGrad.addColorStop(1, "#050f20");
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      // Subtle rim highlight
      ctx.strokeStyle = "rgba(130, 185, 255, 0.32)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // 3) Latitude & longitude 3D wireframe
      ctx.lineWidth = 0.85;
      const latitudes = [-60, -30, 0, 30, 60];
      for (const lat of latitudes) {
        ctx.beginPath();
        let prevVisible = false;
        for (let lon = 0; lon <= 360; lon += 10) {
          const p = rotatePoint(latLonToVec3(lat, lon, 1), st.rotY, st.rotX);
          const proj = project(p, cx, cy, radius);
          const visible = p.z > -0.15;
          if (!visible) {
            prevVisible = false;
            continue;
          }
          if (!prevVisible) {
            ctx.moveTo(proj.x, proj.y);
            prevVisible = true;
          } else {
            ctx.lineTo(proj.x, proj.y);
          }
        }
        ctx.strokeStyle =
          lat === 0 ? "rgba(245, 154, 26, 0.25)" : "rgba(148, 195, 255, 0.16)";
        ctx.stroke();
      }

      for (let lon = 0; lon < 180; lon += 30) {
        ctx.beginPath();
        let prevVisible = false;
        for (let lat = -90; lat <= 90; lat += 8) {
          const p = rotatePoint(latLonToVec3(lat, lon, 1), st.rotY, st.rotX);
          const proj = project(p, cx, cy, radius);
          const visible = p.z > -0.15;
          if (!visible) {
            prevVisible = false;
            continue;
          }
          if (!prevVisible) {
            ctx.moveTo(proj.x, proj.y);
            prevVisible = true;
          } else {
            ctx.lineTo(proj.x, proj.y);
          }
        }
        ctx.strokeStyle = "rgba(148, 195, 255, 0.14)";
        ctx.stroke();
      }

      // 4) 3D surface lattice points
      for (const dot of surfaceDots) {
        const p = rotatePoint(dot, st.rotY, st.rotX);
        if (p.z < -0.1) continue;
        const proj = project(p, cx, cy, radius);
        const alpha = 0.12 + Math.max(0, p.z) * 0.42;
        ctx.fillStyle = `rgba(173, 212, 255, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, 1.3 * proj.scale, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5) 3D great-circle transaction trails + glowing tracer comets
      for (const arc of ARCS) {
        const a = hubVecs[arc.from];
        const b = hubVecs[arc.to];
        const segments = 28;
        ctx.beginPath();
        let started = false;
        for (let s = 0; s <= segments; s++) {
          const t = s / segments;
          const pt = rotatePoint(
            slerpPoint(a, b, t, arc.lift),
            st.rotY,
            st.rotX,
          );
          if (pt.z < -0.25) {
            started = false;
            continue;
          }
          const proj = project(pt, cx, cy, radius);
          if (!started) {
            ctx.moveTo(proj.x, proj.y);
            started = true;
          } else {
            ctx.lineTo(proj.x, proj.y);
          }
        }
        ctx.strokeStyle = "rgba(245, 154, 26, 0.34)";
        ctx.lineWidth = 1.45;
        ctx.stroke();

        // Moving orange tracer pulse along the 3D arc
        const headT = (time * arc.speed + arc.phase) % 1;
        const tailLen = 0.16;
        const tailSteps = 8;
        for (let k = 0; k < tailSteps; k++) {
          const segT = headT - (k / tailSteps) * tailLen;
          if (segT < 0) continue;
          const pt = rotatePoint(
            slerpPoint(a, b, segT, arc.lift),
            st.rotY,
            st.rotX,
          );
          if (pt.z < -0.1) continue;
          const proj = project(pt, cx, cy, radius);
          const fade = 1 - k / tailSteps;
          ctx.fillStyle = `rgba(255, 184, 72, ${(fade * 0.95).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, (1.2 + fade * 2.5) * proj.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6) Active hub beacons on the globe surface
      for (let i = 0; i < hubVecs.length; i++) {
        const p = rotatePoint(hubVecs[i], st.rotY, st.rotX);
        if (p.z < 0.02) continue;
        const proj = project(p, cx, cy, radius);
        const hub = HUBS[i];
        const pulse = 0.5 + 0.5 * Math.sin(time * 3 + i);

        ctx.fillStyle = hub.accent
          ? `rgba(245, 154, 26, ${(0.22 + pulse * 0.2).toFixed(2)})`
          : "rgba(110, 185, 255, 0.24)";
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, (5.5 + pulse * 3) * proj.scale, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hub.accent ? "#ffb547" : "#93c5fd";
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, 2.8 * proj.scale, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7) Front orbital rings + front tokens
      drawOrbitRing(1.32, 0.45, -0.22, true, "rgba(245, 154, 26, 0.55)");
      drawOrbitRing(1.44, -0.52, 0.3, true, "rgba(120, 178, 255, 0.36)");
      projectedTokens
        .filter((t) => t.proj.z >= 0)
        .sort((a, b) => a.proj.z - b.proj.z)
        .forEach(drawTokenPill);

      rafId = window.requestAnimationFrame(drawFrame);
    }

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const st = interactionRef.current;
    if (st.isDragging) {
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.rotY += dx * 0.008;
      st.rotX = Math.max(-0.85, Math.min(0.85, st.rotX + dy * 0.008));
      st.velY = dx * 0.0012;
      st.velX = dy * 0.0012;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
    }

    const box = stageRef.current?.getBoundingClientRect();
    if (!box) return;
    const nx = (e.clientX - box.left) / box.width - 0.5;
    const ny = (e.clientY - box.top) / box.height - 0.5;
    setTilt({ rx: -ny * 10, ry: nx * 12 });
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const st = interactionRef.current;
    st.isDragging = true;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    interactionRef.current.isDragging = false;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }

  function handlePointerLeave() {
    interactionRef.current.isDragging = false;
    setDragging(false);
    setTilt({ rx: 0, ry: 0 });
  }

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerLeave}
      className={`stage-3d relative mx-auto aspect-square w-full max-w-[31rem] select-none touch-none ${
        dragging ? "cursor-grabbing" : "cursor-grab"
      }`}
      aria-label="Interactive 3D crypto transaction tracing globe. Drag to rotate."
    >
      <div
        className="preserve-3d relative h-full w-full rounded-[2rem] border border-white/15 bg-gradient-to-br from-white/10 via-white/[0.03] to-transparent shadow-[0_32px_80px_-20px_rgba(3,10,24,0.85)] transition-transform duration-200 ease-out"
        style={{
          transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
        }}
      >
        {/* Subtle inner specular frame */}
        <div
          className="pointer-events-none absolute inset-0 rounded-[2rem] ring-1 ring-inset ring-white/10"
          aria-hidden="true"
        />

        <canvas
          ref={canvasRef}
          className="h-full w-full rounded-[2rem]"
          aria-hidden="true"
        />

        {/* Floating 3D depth HUD badges */}
        <div
          className="animate-float-3d pointer-events-none absolute top-4 left-4 flex items-center gap-2 rounded-full border border-white/15 bg-[#091a33]/85 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md"
        >
          <Radio className="h-3.5 w-3.5 text-[#f59a1a]" aria-hidden="true" />
          <span>3D Trail Mapping</span>
        </div>

        <div
          className="animate-float-3d-delayed pointer-events-none absolute right-4 bottom-4 flex items-center gap-2 rounded-xl border border-[#f59a1a]/30 bg-[#091a33]/85 px-3.5 py-2 text-xs text-white/90 shadow-xl backdrop-blur-md"
        >
          <ShieldCheck className="h-4 w-4 text-[#f59a1a]" aria-hidden="true" />
          <span>Drag globe to inspect routes</span>
        </div>
      </div>
    </div>
  );
}
