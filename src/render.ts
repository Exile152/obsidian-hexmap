import { HexMap, HEX, SQRT3, hexCenter, hexCorners, hexId, hash2, mapSize, GlyphKind, Terrain } from "./model";
import { drawIcon, drawSymbol } from "./icons";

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
    if (f.icon) drawIcon(g, f.icon, x, y + HEX * 0.02, HEX * 1.05, f.color);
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
  // hexes that open a sub-map get a small nested-hex badge
  if (map.children) {
    for (const k of Object.keys(map.children)) {
      const w = Math.max(2, String(Math.max(map.cols, map.rows)).length);
      const c = parseInt(k.slice(0, w), 10) - 1, r = parseInt(k.slice(w), 10) - 1;
      if (c < c0 || c > c1 || r < r0 || r > r1) continue;
      const [x, y] = hexCenter(c, r);
      g.save();
      hexPath(g, x - HEX * 0.55, y - HEX * 0.45, HEX * 0.17);
      g.fillStyle = "#f4efe3"; g.fill();
      g.lineWidth = HEX * 0.04; g.strokeStyle = INK; g.stroke();
      hexPath(g, x - HEX * 0.55, y - HEX * 0.45, HEX * 0.08);
      g.fillStyle = INK; g.fill();
      g.restore();
    }
  }
  // on a sub-map: outline of the parent hex
  if (map.ratio) {
    const [w, h] = mapSize(map);
    g.save();
    g.setLineDash([HEX * 0.4, HEX * 0.25]);
    g.lineWidth = HEX * 0.12;
    g.strokeStyle = "rgba(192,57,43,0.8)";
    hexPath(g, w / 2, h / 2, HEX * map.ratio);
    g.stroke();
    g.restore();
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

function drawGlyph(g: CanvasRenderingContext2D, kind: GlyphKind, x: number, y: number, c: number, r: number, color: string) {
  // one symbol per hex, a bit darker than the ground, with tiny deterministic jitter
  const jx = (hash2(c, r, 1) - 0.5) * HEX * 0.08;
  const size = HEX * 1.08;
  drawSymbol(g, kind, x + jx, y + HEX * 0.08, size, shade(color, -0.5), null, 0.78);
}
