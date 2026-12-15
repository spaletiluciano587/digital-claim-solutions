"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Compass, Globe2, Search } from "lucide-react";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import type {
  FeatureCollection,
  Geometry,
  Polygon,
  MultiPolygon,
  Position,
} from "geojson";
import worldAtlas from "world-atlas/countries-110m.json";

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface CountryEntry {
  id: string;
  name: string;
  displayName: string;
  rings: Vec3[][];
  center: Vec3;
  lat: number;
  lon: number;
  areaScore: number;
}

interface TrailArc {
  from: [number, number];
  to: [number, number];
  speed: number;
  phase: number;
  lift: number;
}

const SHORT_NAMES: Record<string, string> = {
  "United States of America": "USA",
  "United Kingdom": "UK",
  "United Arab Emirates": "UAE",
  "South Korea": "S. Korea",
  "Russian Federation": "Russia",
  "Dem. Rep. Congo": "DR Congo",
  "Central African Rep.": "CAR",
  "Dominican Rep.": "Dominican Rep.",
  "Bosnia and Herz.": "Bosnia",
  "Czechia": "Czechia",
  "North Macedonia": "N. Macedonia",
  "South Africa": "South Africa",
  "Saudi Arabia": "Saudi Arabia",
  "New Zealand": "New Zealand",
};

const FEATURED_LABEL_NAMES = new Set([
  "United States of America",
  "Canada",
  "Mexico",
  "Brazil",
  "Argentina",
  "Colombia",
  "United Kingdom",
  "France",
  "Germany",
  "Spain",
  "Italy",
  "Poland",
  "Ukraine",
  "Sweden",
  "Norway",
  "Turkey",
  "Georgia",
  "Egypt",
  "Nigeria",
  "South Africa",
  "Kenya",
  "Morocco",
  "Saudi Arabia",
  "United Arab Emirates",
  "Israel",
  "Kazakhstan",
  "Russia",
  "India",
  "China",
  "Japan",
  "South Korea",
  "Thailand",
  "Vietnam",
  "Indonesia",
  "Australia",
  "New Zealand",
]);

const QUICK_COUNTRIES = [
  "United States of America",
  "China",
  "United Kingdom",
  "Germany",
  "United Arab Emirates",
  "Georgia",
  "Brazil",
  "Australia",
];

const ARCS: TrailArc[] = [
  { from: [40.7, -74.0], to: [51.5, -0.1], speed: 0.25, phase: 0.0, lift: 0.24 },
  { from: [51.5, -0.1], to: [41.7, 44.8], speed: 0.28, phase: 0.22, lift: 0.2 },
  { from: [47.3, 8.5], to: [25.2, 55.3], speed: 0.24, phase: 0.45, lift: 0.26 },
  { from: [25.2, 55.3], to: [1.3, 103.8], speed: 0.27, phase: 0.65, lift: 0.25 },
  { from: [31.2, 121.5], to: [35.6, 139.7], speed: 0.34, phase: 0.12, lift: 0.16 },
  { from: [37.7, -122.4], to: [31.2, 121.5], speed: 0.2, phase: 0.78, lift: 0.32 },
  { from: [40.7, -74.0], to: [-23.5, -46.6], speed: 0.22, phase: 0.52, lift: 0.28 },
  { from: [1.3, 103.8], to: [-33.8, 151.2], speed: 0.26, phase: 0.35, lift: 0.24 },
];

const ORBIT_TOKENS = [
  { symbol: "BTC", angle: 0.2, radius: 1.24, tiltX: 0.48, tiltZ: -0.2, speed: 0.34 },
  { symbol: "ETH", angle: 2.3, radius: 1.24, tiltX: 0.48, tiltZ: -0.2, speed: 0.34 },
  { symbol: "SOL", angle: 4.4, radius: 1.24, tiltX: 0.48, tiltZ: -0.2, speed: 0.34 },
  { symbol: "USDT", angle: 1.3, radius: 1.33, tiltX: -0.5, tiltZ: 0.26, speed: -0.26 },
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

function computeRingCenterAndArea(ring: Position[]): {
  lat: number;
  lon: number;
  area: number;
} {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let sumLon = 0;
  let sumLat = 0;
  for (const [lon, lat] of ring) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    sumLon += lon;
    sumLat += lat;
  }
  const n = ring.length || 1;
  const spanLon = Math.min(180, maxLon - minLon);
  const spanLat = maxLat - minLat;
  return {
    lat: sumLat / n,
    lon: sumLon / n,
    area: spanLon * spanLat,
  };
}

function buildCountries(): CountryEntry[] {
  const topology = worldAtlas as unknown as Topology<{
    countries: GeometryCollection<{ name?: string }>;
  }>;
  const collection = feature(
    topology,
    topology.objects.countries,
  ) as unknown as FeatureCollection<Geometry, { name?: string }>;

  const entries: CountryEntry[] = [];

  for (const feat of collection.features) {
    const name = feat.properties?.name?.trim() || "";
    if (!name || name === "Antarctica") continue;

    const geom = feat.geometry;
    const rawRings: Position[][] = [];
    if (geom.type === "Polygon") {
      const poly = geom as Polygon;
      if (poly.coordinates[0]) rawRings.push(poly.coordinates[0]);
    } else if (geom.type === "MultiPolygon") {
      const mpoly = geom as MultiPolygon;
      for (const poly of mpoly.coordinates) {
        if (poly[0]) rawRings.push(poly[0]);
      }
    }

    if (rawRings.length === 0) continue;

    let bestCenter = { lat: 0, lon: 0, area: -1 };
    const rings: Vec3[][] = [];

    for (const raw of rawRings) {
      if (raw.length < 3) continue;
      const stats = computeRingCenterAndArea(raw);
      if (stats.area > bestCenter.area) {
        bestCenter = stats;
      }
      rings.push(raw.map(([lon, lat]) => latLonToVec3(lat, lon, 1)));
    }

    // Override label center for countries with far-flung territories so labels sit cleanly on mainland
    if (name === "United States of America") {
      bestCenter = { lat: 39.5, lon: -98.5, area: 900 };
    } else if (name === "France") {
      bestCenter = { lat: 46.6, lon: 2.3, area: 200 };
    } else if (name === "Russia") {
      bestCenter = { lat: 61.5, lon: 95.0, area: 1400 };
    } else if (name === "Canada") {
      bestCenter = { lat: 56.5, lon: -106.0, area: 900 };
    } else if (name === "China") {
      bestCenter = { lat: 35.8, lon: 104.2, area: 900 };
    }

    entries.push({
      id: String(feat.id ?? name),
      name,
      displayName: SHORT_NAMES[name] ?? name,
      rings,
      center: latLonToVec3(bestCenter.lat, bestCenter.lon, 1),
      lat: bestCenter.lat,
      lon: bestCenter.lon,
      areaScore: bestCenter.area,
    });
  }

  return entries.sort((a, b) => a.name.localeCompare(b.name));
}

const WORLD_COUNTRIES = buildCountries();

export function HeroGlobe3D() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedCountry, setSelectedCountry] = useState<string>(
    "United States of America",
  );
  const [query, setQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  const selectedRef = useRef(selectedCountry);
  useEffect(() => {
    selectedRef.current = selectedCountry;
  }, [selectedCountry]);

  const interactionRef = useRef({
    rotY: (78 * Math.PI) / 180,
    rotX: (-28 * Math.PI) / 180,
    targetRotY: null as number | null,
    targetRotX: null as number | null,
    velY: 0.0028,
    velX: 0,
    isDragging: false,
    lastX: 0,
    lastY: 0,
  });

  const filteredCountries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return WORLD_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.displayName.toLowerCase().includes(q),
    ).slice(0, 6);
  }, [query]);

  function focusCountry(name: string) {
    const match = WORLD_COUNTRIES.find(
      (c) =>
        c.name.toLowerCase() === name.toLowerCase() ||
        c.displayName.toLowerCase() === name.toLowerCase(),
    );
    if (!match) return;
    setSelectedCountry(match.name);
    setQuery("");
    setSearchFocused(false);

    const st = interactionRef.current;
    // Rotate globe smoothly so match.lon / match.lat faces directly forward (z = +1)
    const desiredY = -(match.lon * Math.PI) / 180;
    const desiredX = Math.max(-0.95, Math.min(0.95, -(match.lat * Math.PI) / 180));
    // Normalize shortest angular delta for rotY
    const twoPi = Math.PI * 2;
    let delta = (desiredY - st.rotY) % twoPi;
    if (delta > Math.PI) delta -= twoPi;
    if (delta < -Math.PI) delta += twoPi;
    st.targetRotY = st.rotY + delta;
    st.targetRotX = desiredX;
    st.velY = 0;
    st.velX = 0;
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    const arcVecs = ARCS.map((arc) => ({
      ...arc,
      a: latLonToVec3(arc.from[0], arc.from[1], 1),
      b: latLonToVec3(arc.to[0], arc.to[1], 1),
    }));

    let rafId = 0;
    let time = 0;

    function resize() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    function drawClippedRing(
      ring: Vec3[],
      rotY: number,
      rotX: number,
      cx: number,
      cy: number,
      radius: number,
    ): boolean {
      const clipped: Vec3[] = [];
      let prev = rotatePoint(ring[ring.length - 1], rotY, rotX);

      for (let i = 0; i < ring.length; i++) {
        const curr = rotatePoint(ring[i], rotY, rotX);
        const prevIn = prev.z >= 0;
        const currIn = curr.z >= 0;

        if (prevIn && currIn) {
          clipped.push(curr);
        } else if (prevIn && !currIn) {
          const t = prev.z / (prev.z - curr.z || 1e-6);
          const hx = prev.x + t * (curr.x - prev.x);
          const hy = prev.y + t * (curr.y - prev.y);
          const hl = Math.hypot(hx, hy) || 1;
          clipped.push({ x: hx / hl, y: hy / hl, z: 0 });
        } else if (!prevIn && currIn) {
          const t = prev.z / (prev.z - curr.z || 1e-6);
          const hx = prev.x + t * (curr.x - prev.x);
          const hy = prev.y + t * (curr.y - prev.y);
          const hl = Math.hypot(hx, hy) || 1;
          clipped.push({ x: hx / hl, y: hy / hl, z: 0 });
          clipped.push(curr);
        }
        prev = curr;
      }

      if (clipped.length < 3) return false;

      ctx!.moveTo(cx + clipped[0].x * radius, cy + clipped[0].y * radius);
      for (let i = 1; i < clipped.length; i++) {
        ctx!.lineTo(cx + clipped[i].x * radius, cy + clipped[i].y * radius);
      }
      ctx!.closePath();
      return true;
    }

    function projectOrbit(p: Vec3, cx: number, cy: number, radius: number) {
      const cam = 3.8;
      const scale = cam / (cam - p.z);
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
      const radius = Math.min(w, h) * 0.36;

      const st = interactionRef.current;
      if (!st.isDragging) {
        if (st.targetRotY !== null && st.targetRotX !== null) {
          const dy = st.targetRotY - st.rotY;
          const dx = st.targetRotX - st.rotX;
          st.rotY += dy * 0.09;
          st.rotX += dx * 0.09;
          if (Math.abs(dy) < 0.002 && Math.abs(dx) < 0.002) {
            st.rotY = st.targetRotY;
            st.rotX = st.targetRotX;
            st.targetRotY = null;
            st.targetRotX = null;
            st.velY = 0.0016;
          }
        } else if (!reducedMotion) {
          st.rotY += st.velY;
          st.rotX += st.velX;
          st.velY += (0.0024 - st.velY) * 0.025;
          st.velX *= 0.92;
          st.rotX = Math.max(-1.05, Math.min(1.05, st.rotX));
        }
      }
      if (!reducedMotion) {
        time += 0.016;
      }

      ctx.clearRect(0, 0, w, h);

      // Atmospheric outer glow
      const halo = ctx.createRadialGradient(
        cx,
        cy,
        radius * 0.85,
        cx,
        cy,
        radius * 1.38,
      );
      halo.addColorStop(0, "rgba(44, 118, 212, 0.32)");
      halo.addColorStop(0.55, "rgba(245, 154, 26, 0.12)");
      halo.addColorStop(1, "rgba(6, 17, 33, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.38, 0, Math.PI * 2);
      ctx.fill();

      function drawOrbitRing(
        orbitRadius: number,
        tiltX: number,
        tiltZ: number,
        front: boolean,
        strokeColor: string,
      ) {
        const steps = 96;
        ctx!.lineWidth = front ? 1.3 : 0.9;
        ctx!.strokeStyle = strokeColor;
        ctx!.beginPath();
        let started = false;
        for (let i = 0; i <= steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          const x0 = Math.cos(a) * orbitRadius;
          const z0 = Math.sin(a) * orbitRadius;
          const y1 = -z0 * Math.sin(tiltX);
          const z1 = z0 * Math.cos(tiltX);
          const x2 = x0 * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
          const y2 = x0 * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
          if ((z1 >= 0) !== front) {
            started = false;
            continue;
          }
          const proj = projectOrbit({ x: x2, y: y2, z: z1 }, cx, cy, radius);
          if (!started) {
            ctx!.moveTo(proj.x, proj.y);
            started = true;
          } else {
            ctx!.lineTo(proj.x, proj.y);
          }
        }
        ctx!.stroke();
      }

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
          proj: projectOrbit({ x: x2, y: y2, z: z1 }, cx, cy, radius),
        };
      });

      function drawTokenPill(item: (typeof projectedTokens)[number]) {
        const { x, y, scale, z } = item.proj;
        const alpha = Math.max(0.32, Math.min(1, (z + 1.4) / 2.2));
        const pw = 42 * scale * 0.9;
        const ph = 21 * scale * 0.9;
        ctx!.save();
        ctx!.globalAlpha = alpha;
        ctx!.fillStyle = z > 0 ? "rgba(10, 27, 52, 0.92)" : "rgba(10, 27, 52, 0.55)";
        ctx!.strokeStyle =
          z > 0 ? "rgba(245, 154, 26, 0.85)" : "rgba(148, 184, 232, 0.3)";
        ctx!.lineWidth = 1.15;
        ctx!.beginPath();
        ctx!.roundRect(x - pw / 2, y - ph / 2, pw, ph, ph / 2);
        ctx!.fill();
        ctx!.stroke();
        ctx!.fillStyle = z > 0 ? "#ffffff" : "rgba(255,255,255,0.72)";
        ctx!.font = `700 ${Math.round(9.5 * scale)}px ui-monospace, monospace`;
        ctx!.textAlign = "center";
        ctx!.textBaseline = "middle";
        ctx!.fillText(item.symbol, x, y + 0.5);
        ctx!.restore();
      }

      // 1) Back orbit rings + tokens
      drawOrbitRing(1.24, 0.48, -0.2, false, "rgba(245, 154, 26, 0.18)");
      drawOrbitRing(1.33, -0.5, 0.26, false, "rgba(120, 178, 255, 0.14)");
      projectedTokens
        .filter((t) => t.proj.z < 0)
        .sort((a, b) => a.proj.z - b.proj.z)
        .forEach(drawTokenPill);

      // 2) Ocean sphere base
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();

      const oceanGrad = ctx.createRadialGradient(
        cx - radius * 0.32,
        cy - radius * 0.32,
        radius * 0.08,
        cx,
        cy,
        radius * 1.05,
      );
      oceanGrad.addColorStop(0, "#1c4b85");
      oceanGrad.addColorStop(0.5, "#0d2a52");
      oceanGrad.addColorStop(0.88, "#071830");
      oceanGrad.addColorStop(1, "#040d1c");
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

      // Subtle latitude/longitude graticule
      ctx.lineWidth = 0.6;
      ctx.strokeStyle = "rgba(148, 195, 255, 0.1)";
      for (const lat of [-60, -30, 0, 30, 60]) {
        ctx.beginPath();
        let started = false;
        for (let lon = -180; lon <= 180; lon += 8) {
          const p = rotatePoint(latLonToVec3(lat, lon, 1), st.rotY, st.rotX);
          if (p.z < 0) {
            started = false;
            continue;
          }
          const px = cx + p.x * radius;
          const py = cy + p.y * radius;
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      }
      for (let lon = -180; lon < 180; lon += 30) {
        ctx.beginPath();
        let started = false;
        for (let lat = -85; lat <= 85; lat += 6) {
          const p = rotatePoint(latLonToVec3(lat, lon, 1), st.rotY, st.rotX);
          if (p.z < 0) {
            started = false;
            continue;
          }
          const px = cx + p.x * radius;
          const py = cy + p.y * radius;
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      }

      // 3) Real world country polygons & borders
      const activeCountryName = selectedRef.current;

      for (const country of WORLD_COUNTRIES) {
        const isSelected = country.name === activeCountryName;
        ctx.beginPath();
        let anyVisible = false;
        for (const ring of country.rings) {
          if (drawClippedRing(ring, st.rotY, st.rotX, cx, cy, radius)) {
            anyVisible = true;
          }
        }
        if (!anyVisible) continue;

        ctx.fillStyle = isSelected
          ? "rgba(245, 154, 26, 0.72)"
          : "rgba(56, 134, 214, 0.48)";
        ctx.fill();

        ctx.strokeStyle = isSelected
          ? "rgba(255, 224, 160, 0.95)"
          : "rgba(164, 212, 255, 0.42)";
        ctx.lineWidth = isSelected ? 1.35 : 0.75;
        ctx.stroke();
      }

      // 4) Real country name labels projected onto the rotating 3D globe
      const placedLabels: { x: number; y: number; w: number; h: number }[] = [];

      // Prioritize selected country first, then featured major nations
      const labelCandidates = WORLD_COUNTRIES.filter(
        (c) =>
          c.name === activeCountryName || FEATURED_LABEL_NAMES.has(c.name),
      )
        .map((c) => ({
          country: c,
          rot: rotatePoint(c.center, st.rotY, st.rotX),
          selected: c.name === activeCountryName,
        }))
        .filter((item) => item.rot.z > 0.24)
        .sort((a, b) => {
          if (a.selected !== b.selected) return a.selected ? -1 : 1;
          return b.rot.z - a.rot.z;
        });

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const item of labelCandidates) {
        const lx = cx + item.rot.x * radius;
        const ly = cy + item.rot.y * radius;
        const labelText = item.country.displayName;
        const fontSize = item.selected ? 11.5 : 9.5;
        ctx.font = `${item.selected ? 700 : 600} ${fontSize}px Inter, system-ui, sans-serif`;
        const textWidth = ctx.measureText(labelText).width;
        const boxW = textWidth + 12;
        const boxH = fontSize + 7;

        const collides = placedLabels.some(
          (p) =>
            Math.abs(p.x - lx) < (p.w + boxW) * 0.52 &&
            Math.abs(p.y - ly) < (p.h + boxH) * 0.62,
        );
        if (collides && !item.selected) continue;

        placedLabels.push({ x: lx, y: ly, w: boxW, h: boxH });

        const alpha = Math.min(1, (item.rot.z - 0.18) * 1.45);
        ctx.save();
        ctx.globalAlpha = item.selected ? 1 : alpha * 0.92;

        if (item.selected) {
          ctx.fillStyle = "rgba(8, 22, 42, 0.9)";
          ctx.strokeStyle = "rgba(245, 154, 26, 0.95)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(lx - boxW / 2, ly - boxH / 2, boxW, boxH, boxH / 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#ffe5b4";
        } else {
          ctx.fillStyle = "rgba(7, 20, 39, 0.62)";
          ctx.beginPath();
          ctx.roundRect(lx - boxW / 2, ly - boxH / 2, boxW, boxH, 6);
          ctx.fill();
          ctx.fillStyle = "rgba(235, 246, 255, 0.96)";
        }

        ctx.fillText(labelText, lx, ly + 0.5);
        ctx.restore();
      }

      // Soft 3D spherical lighting & limb shadow
      const shadeGrad = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.35,
        radius * 0.15,
        cx,
        cy,
        radius,
      );
      shadeGrad.addColorStop(0, "rgba(255, 255, 255, 0.08)");
      shadeGrad.addColorStop(0.62, "rgba(0, 0, 0, 0)");
      shadeGrad.addColorStop(1, "rgba(3, 10, 22, 0.58)");
      ctx.fillStyle = shadeGrad;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

      ctx.restore();

      // Globe rim highlight
      ctx.strokeStyle = "rgba(130, 192, 255, 0.42)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.stroke();

      // 5) Elevated 3D great-circle crypto trace arcs & moving orange tracers
      for (const arc of arcVecs) {
        const segments = 26;
        ctx.beginPath();
        let started = false;
        for (let s = 0; s <= segments; s++) {
          const t = s / segments;
          const pt = rotatePoint(
            slerpPoint(arc.a, arc.b, t, arc.lift),
            st.rotY,
            st.rotX,
          );
          if (pt.z < -0.1) {
            started = false;
            continue;
          }
          const px = cx + pt.x * radius;
          const py = cy + pt.y * radius;
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.strokeStyle = "rgba(245, 154, 26, 0.42)";
        ctx.lineWidth = 1.35;
        ctx.stroke();

        const headT = (time * arc.speed + arc.phase) % 1;
        const tailSteps = 7;
        for (let k = 0; k < tailSteps; k++) {
          const segT = headT - (k / tailSteps) * 0.14;
          if (segT < 0) continue;
          const pt = rotatePoint(
            slerpPoint(arc.a, arc.b, segT, arc.lift),
            st.rotY,
            st.rotX,
          );
          if (pt.z < 0) continue;
          const fade = 1 - k / tailSteps;
          ctx.fillStyle = `rgba(255, 186, 73, ${(fade * 0.95).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(
            cx + pt.x * radius,
            cy + pt.y * radius,
            1.1 + fade * 2.2,
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
      }

      // 6) Front orbital rings + tokens
      drawOrbitRing(1.24, 0.48, -0.2, true, "rgba(245, 154, 26, 0.45)");
      drawOrbitRing(1.33, -0.5, 0.26, true, "rgba(120, 178, 255, 0.3)");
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

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    const st = interactionRef.current;
    st.isDragging = true;
    st.targetRotY = null;
    st.targetRotX = null;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const st = interactionRef.current;
    if (!st.isDragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.rotY += dx * 0.0085;
    st.rotX = Math.max(-1.05, Math.min(1.05, st.rotX - dy * 0.0085));
    st.velY = dx * 0.0012;
    st.velX = -dy * 0.0012;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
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
  }

  return (
    <div className="mx-auto flex w-full max-w-[32rem] flex-col gap-3">
      {/* Interactive 3D World Globe Stage */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className={`relative aspect-square w-full select-none touch-none overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-br from-white/10 via-white/[0.03] to-transparent shadow-[0_32px_80px_-20px_rgba(3,10,24,0.85)] ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        aria-label="Interactive 3D world globe showing countries globally. Drag to rotate."
      >
        <canvas
          ref={canvasRef}
          className="h-full w-full"
          aria-hidden="true"
        />

        <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-2 rounded-full border border-white/15 bg-[#091a33]/85 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md">
          <Globe2 className="h-3.5 w-3.5 text-[#f59a1a]" aria-hidden="true" />
          <span>Global Coverage · 170+ Countries</span>
        </div>

        <div className="pointer-events-none absolute right-4 bottom-4 flex items-center gap-2 rounded-xl border border-[#f59a1a]/30 bg-[#091a33]/85 px-3 py-1.5 text-xs text-white/90 shadow-xl backdrop-blur-md">
          <Compass className="h-3.5 w-3.5 text-[#f59a1a]" aria-hidden="true" />
          <span>Drag globe to rotate</span>
        </div>
      </div>

      {/* Find Your Country Search + Quick Chips */}
      <div className="relative rounded-2xl border border-white/15 bg-[#091a33]/80 p-3 backdrop-blur-md">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-white/55"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find your country on the globe (e.g. USA, China, Germany)..."
            aria-label="Find your country on the 3D globe"
            className="h-9 w-full rounded-xl border border-white/15 bg-white/8 pr-3 pl-9 text-xs text-white placeholder:text-white/55 focus:border-[#f59a1a]/70 focus:outline-none"
          />
        </div>

        {searchFocused && filteredCountries.length > 0 ? (
          <ul className="absolute inset-x-3 top-13 z-30 overflow-hidden rounded-xl border border-white/15 bg-[#0b1f3a] shadow-2xl">
            {filteredCountries.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    focusCountry(c.name);
                  }}
                  className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs text-white transition hover:bg-[#f59a1a]/20"
                >
                  <span className="font-medium">{c.name}</span>
                  <span className="text-[11px] text-[#f59a1a]">Locate</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {QUICK_COUNTRIES.map((countryName) => {
            const label = SHORT_NAMES[countryName] ?? countryName;
            const active = selectedCountry === countryName;
            return (
              <button
                key={countryName}
                type="button"
                onClick={() => focusCountry(countryName)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                  active
                    ? "bg-[#f59a1a] text-[#1a1205]"
                    : "bg-white/10 text-white/85 hover:bg-white/20"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
