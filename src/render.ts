import { HexMap, HEX, SQRT3, hexCenter, hexCorners, hexId, hash2, mapSize, GlyphKind, Terrain } from "./model";
import { drawIcon } from "./icons";

export interface RenderOptions {
  /** screen px per world unit */
  zoom: number;
  panX: number;
  panY: number;
  dpr: number;
  width: number;   // css px
  height: number;  // css px
  selected?: [number, number] | null;
  hover?: [number, number] | null;
  brush?: [number, number][] | null;
  linkExists?: (link: string) => boolean;
  background?: string;
}

const INK = "#2b2520";

export function render(g: CanvasRenderingContext2D, map: HexMap, o: RenderOptions) {
  const { zoom, panX, panY, dpr } = o;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = o.background ?? "#d9d2c3";
  g.fillRect(0, 0, o.width * dpr, o.height * dpr);
  g.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * panX, dpr * panY);

  // visible world rect
  const x0 = -panX / zoom - HEX * 2, y0 = -panY / zoom - HEX * 2;
  const x1 = (o.width - panX) / zoom + HEX * 2, y1 = (o.height - panY) / zoom + HEX * 2;
  const c0 = Math.max(0, Math.floor((x0 - HEX) / (HEX * 1.5)));
  const c1 = Math.min(map.cols - 1, Math.ceil((x1 - HEX) / (HEX * 1.5)));
  const r0 = Math.max(0, Math.floor(y0 / (SQRT3 * HEX)) - 1);
  const r1 = Math.min(map.rows - 1, Math.ceil(y1 / (SQRT3 * HEX)));

  drawMapLayers(g, map, c0, c1, r0, r1, zoom, o.linkExists);

  // brush preview
  if (o.brush) {
    g.save();
    g.fillStyle = "rgba(255,255,255,0.25)";
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = 2 / zoom;
    for (const [c, r] of o.brush) {
      hexPath(g, ...hexCenter(c, r));
      g.fill();
      g.stroke();
    }
    g.restore();
  }
  if (o.hover && !o.brush) {
    g.save();
    g.strokeStyle = "rgba(255,255,255,0.85)";
    g.lineWidth = 2 / zoom;
    hexPath(g, ...hexCenter(...o.hover));
    g.stroke();
    g.restore();
  }
  if (o.selected) {
    g.save();
    g.strokeStyle = "#c0392b";
    g.lineWidth = Math.max(3 / zoom, 2);
    hexPath(g, ...hexCenter(...o.selected), HEX - 1.5);
    g.stroke();
    g.restore();
  }
}

/** Draw the whole map into a fresh canvas, for PNG export. */
export function renderFull(map: HexMap, scale = 2, linkExists?: (l: string) => boolean): HTMLCanvasElement {
  const [w, h] = mapSize(map);
  const pad = 8;
  const cv = document.createElement("canvas");
  cv.width = Math.ceil((w + pad * 2) * scale);
  cv.height = Math.ceil((h + pad * 2) * scale);
  const g = cv.getContext("2d")!;
  g.setTransform(scale, 0, 0, scale, pad * scale, pad * scale);
  drawMapLayers(g, map, 0, map.cols - 1, 0, map.rows - 1, scale, linkExists, true);
  return cv;
}

function drawMapLayers(
  g: CanvasRenderingContext2D, map: HexMap, c0: number, c1: number, r0: number, r1: number,
  zoom: number, linkExists?: (l: string) => boolean, exporting = false,
) {
  const tmap: Record<string, Terrain> = {};
  for (const t of map.terrains) tmap[t.id] = t;
  const view = map.view ?? { showGrid: true, showNumbers: true, showLabels: true };

  // 1. fills (slightly oversized to hide hairline seams)
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const t = tmap[map.terrain[r][c]];
    const [x, y] = hexCenter(c, r);
    hexPath(g, x, y, HEX + 0.6);
    g.fillStyle = t?.color ?? "#ff00ff";
    g.fill();
  }
  // 2. glyphs (skip when zoomed far out: they become noise)
  if (zoom * HEX > 9) {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const t = tmap[map.terrain[r][c]];
      if (!t || t.glyph === "none") continue;
      const [x, y] = hexCenter(c, r);
      drawGlyph(g, t.glyph, x, y, c, r, t.color);
    }
  }
  // 3. grid
  if (view.showGrid) {
    g.save();
    g.strokeStyle = "rgba(43,37,32,0.35)";
    g.lineWidth = Math.max(0.6, 1 / zoom);
    g.beginPath();
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const [x, y] = hexCenter(c, r);
      const pts = hexCorners(x, y);
      g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < 6; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.closePath();
    }
    g.stroke();
    g.restore();
  }
  // 4. numbers
  if (view.showNumbers && zoom * HEX > 18) {
    g.save();
    g.font = `${HEX * 0.24}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "top";
    g.fillStyle = "rgba(43,37,32,0.6)";
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const [x, y] = hexCenter(c, r);
      g.fillText(hexId(c, r, map), x, y - HEX * 0.8);
    }
    g.restore();
  }
  // 5. icons, link markers, labels
  const labels: [number, number, string][] = [];
  for (const [k, f] of Object.entries(map.features)) {
    const w = Math.max(2, String(Math.max(map.cols, map.rows)).length);
    const c = parseInt(k.slice(0, w), 10) - 1, r = parseInt(k.slice(w), 10) - 1;
    if (c < c0 || c > c1 || r < r0 || r > r1) continue;
    const [x, y] = hexCenter(c, r);
    if (f.icon) drawIcon(g, f.icon, x, y + HEX * 0.05, HEX * 0.78, f.color || "#f4efe3");
    if (f.link && !exporting) {
      const ok = linkExists ? linkExists(f.link) : true;
      g.save();
      g.beginPath();
      g.arc(x + HEX * 0.55, y - HEX * 0.45, HEX * 0.11, 0, Math.PI * 2);
      g.fillStyle = ok ? "#6b4fa0" : "rgba(107,79,160,0.25)";
      g.fill();
      g.lineWidth = HEX * 0.035;
      g.strokeStyle = "#f4efe3";
      g.stroke();
      g.restore();
    }
    if (f.label && view.showLabels) labels.push([x, y, f.label]);
  }
  if (labels.length && zoom * HEX > 10) {
    g.save();
    g.font = `600 ${HEX * 0.34}px Georgia, "Times New Roman", serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    for (const [x, y, text] of labels) {
      const ly = y + HEX * 0.62;
      g.lineWidth = HEX * 0.12;
      g.strokeStyle = "rgba(244,239,227,0.92)";
      g.strokeText(text, x, ly);
      g.fillStyle = INK;
      g.fillText(text, x, ly);
    }
    g.restore();
  }
}

export function hexPath(g: CanvasRenderingContext2D, x: number, y: number, r = HEX) {
  const pts = hexCorners(x, y, r);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < 6; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}

function shade(hex: string, amt: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * (amt < 0 ? v : 255 - v))));
  const r = f(n >> 16), gg = f((n >> 8) & 255), b = f(n & 255);
  return `rgb(${r},${gg},${b})`;
}

/** Scatter points inside the hex, deterministic per hex. */
function scatter(c: number, r: number, n: number, spread: number, seed: number): [number, number][] {
  const out: [number, number][] = [];
  // a loose jittered layout so things don't clump
  const base: [number, number][] = [[0, 0], [-0.45, -0.3], [0.45, -0.3], [-0.45, 0.32], [0.45, 0.32], [0, -0.55], [0, 0.55]];
  for (let i = 0; i < n; i++) {
    const b = base[i % base.length];
    const jx = (hash2(c, r, seed + i * 2) - 0.5) * 0.28;
    const jy = (hash2(c, r, seed + i * 2 + 1) - 0.5) * 0.22;
    out.push([(b[0] + jx) * HEX * spread, (b[1] + jy) * HEX * spread]);
  }
  return out;
}

function drawGlyph(g: CanvasRenderingContext2D, kind: GlyphKind, x: number, y: number, c: number, r: number, color: string) {
  const dark = shade(color, -0.45);
  const darker = shade(color, -0.62);
  const light = shade(color, 0.35);
  const s = HEX;
  g.save();
  g.translate(x, y);
  g.lineCap = "round";
  g.lineJoin = "round";
  g.lineWidth = s * 0.045;
  g.strokeStyle = dark;
  switch (kind) {
    case "waves": {
      for (const [dx, dy] of scatter(c, r, 3, 0.9, 11)) {
        g.beginPath();
        g.moveTo(dx - s * 0.18, dy);
        g.quadraticCurveTo(dx - s * 0.09, dy - s * 0.08, dx, dy);
        g.quadraticCurveTo(dx + s * 0.09, dy + s * 0.08, dx + s * 0.18, dy);
        g.strokeStyle = shade(color, 0.3);
        g.stroke();
      }
      break;
    }
    case "grass": {
      for (const [dx, dy] of scatter(c, r, 5, 0.85, 21)) {
        g.beginPath();
        g.moveTo(dx - s * 0.06, dy - s * 0.08); g.lineTo(dx - s * 0.02, dy);
        g.moveTo(dx, dy - s * 0.11); g.lineTo(dx + s * 0.01, dy);
        g.moveTo(dx + s * 0.07, dy - s * 0.08); g.lineTo(dx + s * 0.03, dy);
        g.lineWidth = s * 0.03;
        g.stroke();
      }
      break;
    }
    case "farm": {
      g.save();
      g.rotate((hash2(c, r, 5) - 0.5) * 0.9);
      g.lineWidth = s * 0.03;
      for (let i = -3; i <= 3; i++) {
        const yy = i * s * 0.16;
        const half = Math.sqrt(Math.max(0, (s * 0.72) ** 2 - yy * yy));
        g.beginPath(); g.moveTo(-half, yy); g.lineTo(half, yy); g.stroke();
      }
      g.restore();
      break;
    }
    case "forest":
    case "jungle": {
      const pts = scatter(c, r, kind === "jungle" ? 7 : 5, 0.78, 31).sort((a, b) => a[1] - b[1]);
      for (const [dx, dy] of pts) {
        const tr = s * (kind === "jungle" ? 0.2 : 0.17);
        g.beginPath(); g.moveTo(dx, dy + tr * 0.6); g.lineTo(dx, dy + tr * 1.5);
        g.strokeStyle = darker; g.stroke();
        g.beginPath(); g.arc(dx, dy, tr, 0, Math.PI * 2);
        g.fillStyle = shade(color, kind === "jungle" ? -0.25 : -0.12); g.fill();
        g.strokeStyle = darker; g.stroke();
        g.beginPath(); g.arc(dx - tr * 0.3, dy - tr * 0.3, tr * 0.35, 0, Math.PI * 2);
        g.fillStyle = light; g.globalAlpha = 0.5; g.fill(); g.globalAlpha = 1;
      }
      break;
    }
    case "pines": {
      const pts = scatter(c, r, 6, 0.78, 41).sort((a, b) => a[1] - b[1]);
      for (const [dx, dy] of pts) {
        const h = s * 0.42, w = s * 0.15;
        g.beginPath();
        g.moveTo(dx, dy - h / 2);
        g.lineTo(dx + w, dy + h / 2); g.lineTo(dx - w, dy + h / 2); g.closePath();
        g.fillStyle = shade(color, -0.2); g.fill();
        g.strokeStyle = darker; g.stroke();
        g.beginPath(); g.moveTo(dx, dy + h / 2); g.lineTo(dx, dy + h * 0.68); g.stroke();
      }
      break;
    }
    case "hills": {
      for (const [dx, dy] of scatter(c, r, 3, 0.75, 51)) {
        const w = s * 0.3;
        g.beginPath();
        g.moveTo(dx - w, dy + s * 0.08);
        g.quadraticCurveTo(dx, dy - s * 0.32, dx + w, dy + s * 0.08);
        g.fillStyle = shade(color, 0.12); g.fill();
        g.stroke();
        g.beginPath();
        g.moveTo(dx + w * 0.15, dy - s * 0.08); g.quadraticCurveTo(dx + w * 0.55, dy - s * 0.05, dx + w * 0.7, dy + s * 0.05);
        g.lineWidth = s * 0.03; g.stroke(); g.lineWidth = s * 0.045;
      }
      break;
    }
    case "mountains": {
      const peaks: [number, number, number][] = [
        [0, s * 0.08, 1.1], [-s * 0.3, s * 0.3, 0.8], [s * 0.3, s * 0.34, 0.75],
      ];
      for (const [dx, dy, k] of peaks) {
        const jx = (hash2(c, r, 61 + dx) - 0.5) * s * 0.12;
        const h = s * 0.55 * k, w = s * 0.34 * k;
        const px = dx + jx, py = dy - h;
        g.beginPath();
        g.moveTo(dx - w + jx, dy); g.lineTo(px, py); g.lineTo(dx + w + jx, dy); g.closePath();
        g.fillStyle = shade(color, 0.25); g.fill();
        // shaded side
        g.beginPath(); g.moveTo(px, py); g.lineTo(dx + w + jx, dy); g.lineTo(px + w * 0.1, dy); g.closePath();
        g.fillStyle = shade(color, -0.25); g.fill();
        // snow cap
        g.beginPath(); g.moveTo(px - w * 0.28, py + h * 0.28); g.lineTo(px, py); g.lineTo(px + w * 0.28, py + h * 0.28);
        g.lineTo(px + w * 0.08, py + h * 0.2); g.lineTo(px - w * 0.05, py + h * 0.3); g.closePath();
        g.fillStyle = "#f6f4ef"; g.fill();
        g.beginPath(); g.moveTo(dx - w + jx, dy); g.lineTo(px, py); g.lineTo(dx + w + jx, dy);
        g.strokeStyle = darker; g.stroke();
      }
      break;
    }
    case "swamp": {
      for (const [dx, dy] of scatter(c, r, 5, 0.85, 71)) {
        g.beginPath();
        g.moveTo(dx - s * 0.14, dy); g.lineTo(dx + s * 0.14, dy);
        g.lineWidth = s * 0.03; g.stroke();
        g.beginPath();
        g.moveTo(dx - s * 0.07, dy); g.lineTo(dx - s * 0.1, dy - s * 0.12);
        g.moveTo(dx, dy); g.lineTo(dx, dy - s * 0.16);
        g.moveTo(dx + s * 0.07, dy); g.lineTo(dx + s * 0.1, dy - s * 0.12);
        g.stroke();
      }
      g.globalAlpha = 0.35;
      for (const [dx, dy] of scatter(c, r, 2, 0.6, 77)) {
        g.beginPath(); g.ellipse(dx, dy + s * 0.15, s * 0.16, s * 0.05, 0, 0, Math.PI * 2);
        g.fillStyle = "#4f7b8c"; g.fill();
      }
      break;
    }
    case "dunes": {
      for (const [dx, dy] of scatter(c, r, 3, 0.8, 81)) {
        g.beginPath();
        g.moveTo(dx - s * 0.25, dy + s * 0.05);
        g.quadraticCurveTo(dx - s * 0.05, dy - s * 0.12, dx + s * 0.25, dy + s * 0.03);
        g.lineWidth = s * 0.035; g.stroke();
      }
      g.fillStyle = dark;
      for (let i = 0; i < 9; i++) {
        const dx = (hash2(c, r, 90 + i) - 0.5) * s * 1.2, dy = (hash2(c, r, 120 + i) - 0.5) * s * 1.1;
        g.fillRect(dx, dy, s * 0.03, s * 0.03);
      }
      break;
    }
    case "cracks": {
      g.lineWidth = s * 0.03;
      for (let i = 0; i < 3; i++) {
        let px = (hash2(c, r, 130 + i) - 0.5) * s * 0.9, py = (hash2(c, r, 140 + i) - 0.5) * s * 0.9;
        g.beginPath(); g.moveTo(px, py);
        for (let j = 0; j < 3; j++) {
          px += (hash2(c, r, 150 + i * 5 + j) - 0.5) * s * 0.4;
          py += (hash2(c, r, 170 + i * 5 + j) - 0.3) * s * 0.3;
          g.lineTo(px, py);
        }
        g.stroke();
      }
      break;
    }
    case "snow": {
      g.strokeStyle = "#b9c6cf";
      for (const [dx, dy] of scatter(c, r, 4, 0.8, 191)) {
        g.beginPath();
        g.moveTo(dx - s * 0.12, dy); g.quadraticCurveTo(dx, dy - s * 0.07, dx + s * 0.12, dy);
        g.lineWidth = s * 0.03; g.stroke();
      }
      break;
    }
    case "ruins": {
      g.fillStyle = dark;
      for (const [dx, dy] of scatter(c, r, 4, 0.8, 201)) {
        g.fillRect(dx - s * 0.08, dy - s * 0.12, s * 0.06, s * 0.14);
        g.fillRect(dx, dy - s * 0.06, s * 0.1, s * 0.06);
      }
      break;
    }
    case "none":
      break;
  }
  g.restore();
}
