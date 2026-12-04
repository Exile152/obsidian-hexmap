// Map data, coordinates and editing operations. No Obsidian or DOM here.
import { OLD_GLYPHS, OLD_ICON_IDS } from "./icons";

export interface Terrain {
  id: string;
  name: string;
  color: string;
  glyph: GlyphKind;
}

/** "none" or a game-icons symbol id (see TERRAIN_SYMBOLS) */
export type GlyphKind = string;

export interface HexFeature {
  icon?: string;     // icon id, see icons.ts
  label?: string;    // text drawn on the map
  link?: string;     // note linktext, e.g. "Darsburg" or "Lugares/Darsburg"
  notes?: string;    // GM notes, never drawn
  color?: string;    // optional tint for the icon (faction colour etc.)
}

export interface HexMap {
  version: 1;
  name: string;
  cols: number;
  rows: number;
  hexKm: number;
  terrains: Terrain[];
  /** terrain[row][col] = terrain id */
  terrain: string[][];
  /** keyed by hex number, e.g. "0101" */
  features: Record<string, HexFeature>;
  view?: { showGrid: boolean; showNumbers: boolean; showLabels: boolean };
  /** sub-maps, keyed by the hex number they zoom into */
  children?: Record<string, HexMap>;
  /** set on a sub-map: how many of its hexes fit across one parent hex */
  ratio?: number;
}

export const DEFAULT_TERRAINS: Terrain[] = [
  { id: "ocean", name: "Oceano", color: "#5b86b0", glyph: "waves" },
  { id: "water", name: "Lago / água rasa", color: "#86b2cf", glyph: "wave-crest" },
  { id: "plains", name: "Planície", color: "#c9cf8a", glyph: "grass" },
  { id: "farm", name: "Campos cultivados", color: "#dccd8e", glyph: "wheat" },
  { id: "forest", name: "Floresta", color: "#8fb070", glyph: "forest" },
  { id: "pines", name: "Pinheiral", color: "#6f9a66", glyph: "pine-tree" },
  { id: "jungle", name: "Mata fechada", color: "#5d8c55", glyph: "jungle" },
  { id: "hills", name: "Colinas", color: "#bfb57a", glyph: "hills" },
  { id: "mountains", name: "Montanhas", color: "#ab9f8a", glyph: "peaks" },
  { id: "swamp", name: "Pântano", color: "#8fa27a", glyph: "reed" },
  { id: "desert", name: "Deserto", color: "#e3cf9b", glyph: "cactus" },
  { id: "badlands", name: "Ermo", color: "#c9a882", glyph: "dead-wood" },
  { id: "snow", name: "Neve / geleira", color: "#eef1f3", glyph: "snowflake-1" },
  { id: "ruins", name: "Ruínas antigas", color: "#aaa59b", glyph: "ancient-ruins" },
];

export function newMap(name: string, cols: number, rows: number, hexKm: number, fill = "plains"): HexMap {
  return {
    version: 1,
    name,
    cols,
    rows,
    hexKm,
    terrains: DEFAULT_TERRAINS.map((t) => ({ ...t })),
    terrain: Array.from({ length: rows }, () => Array.from({ length: cols }, () => fill)),
    features: {},
    view: { showGrid: true, showNumbers: true, showLabels: true },
  };
}

export function parseMap(text: string, fallbackName = "Mapa"): HexMap {
  if (!text.trim()) return newMap(fallbackName, 40, 30, 15);
  return parseRaw(JSON.parse(text), fallbackName);
}

function parseRaw(raw: any, fallbackName: string): HexMap {
  const cols = clampInt(raw.cols, 1, 400, 40);
  const rows = clampInt(raw.rows, 1, 400, 30);
  const terrains: Terrain[] = Array.isArray(raw.terrains) && raw.terrains.length
    ? raw.terrains.map((t: any, i: number) => ({
        id: String(t.id ?? `t${i}`),
        name: String(t.name ?? t.id ?? `Terreno ${i}`),
        color: String(t.color ?? "#cccccc"),
        glyph: OLD_GLYPHS[t.glyph] ?? String(t.glyph ?? "none"),
      }))
    : DEFAULT_TERRAINS.map((t) => ({ ...t }));
  const fill = terrains[0].id;
  const terrain: string[][] = [];
  for (let r = 0; r < rows; r++) {
    const src = Array.isArray(raw.terrain?.[r]) ? raw.terrain[r] : [];
    terrain.push(Array.from({ length: cols }, (_, c) => (typeof src[c] === "string" ? src[c] : fill)));
  }
  const features: Record<string, HexFeature> = {};
  if (raw.features && typeof raw.features === "object") {
    for (const [k, v] of Object.entries<any>(raw.features)) {
      if (v && typeof v === "object") {
        features[k] = cleanFeature(v) ?? {};
        const ic = features[k].icon;
        if (ic && OLD_ICON_IDS[ic]) features[k].icon = OLD_ICON_IDS[ic];
      }
      if (!Object.keys(features[k] ?? {}).length) delete features[k];
    }
  }
  let children: Record<string, HexMap> | undefined;
  if (raw.children && typeof raw.children === "object") {
    children = {};
    for (const [k, v] of Object.entries<any>(raw.children)) {
      if (v && typeof v === "object") children[k] = parseRaw(v, `${fallbackName} ${k}`);
    }
  }
  return {
    version: 1,
    children,
    ratio: Number(raw.ratio) > 0 ? Number(raw.ratio) : undefined,
    name: String(raw.name ?? fallbackName),
    cols,
    rows,
    hexKm: Number(raw.hexKm) || 15,
    terrains,
    terrain,
    features,
    view: {
      showGrid: raw.view?.showGrid ?? true,
      showNumbers: raw.view?.showNumbers ?? true,
      showLabels: raw.view?.showLabels ?? true,
    },
  };
}

/** One terrain row per line keeps the file readable and diff-friendly. */
export function serializeMap(map: HexMap): string {
  return ser(map, "") + "\n";
}

function ser(map: HexMap, ind: string): string {
  const head: Record<string, unknown> = {
    version: map.version, name: map.name, cols: map.cols, rows: map.rows, hexKm: map.hexKm,
  };
  if (map.ratio) head.ratio = map.ratio;
  head.view = map.view;
  const i1 = ind + "  ", i2 = ind + "    ";
  const lines: string[] = [];
  lines.push("{");
  for (const [k, v] of Object.entries(head)) lines.push(`${i1}${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  lines.push(`${i1}"terrains": [`);
  lines.push(map.terrains.map((t) => i2 + JSON.stringify(t)).join(",\n"));
  lines.push(`${i1}],`);
  lines.push(`${i1}"terrain": [`);
  lines.push(map.terrain.map((row) => i2 + JSON.stringify(row)).join(",\n"));
  lines.push(`${i1}],`);
  const keys = Object.keys(map.features).sort();
  const kids = Object.keys(map.children ?? {}).sort();
  lines.push(`${i1}"features": {`);
  if (keys.length) lines.push(keys.map((k) => `${i2}${JSON.stringify(k)}: ${JSON.stringify(map.features[k])}`).join(",\n"));
  lines.push(`${i1}}${kids.length ? "," : ""}`);
  if (kids.length) {
    lines.push(`${i1}"children": {`);
    lines.push(kids.map((k) => `${i2}${JSON.stringify(k)}: ${ser(map.children![k], i2)}`).join(",\n"));
    lines.push(`${i1}}`);
  }
  lines.push(ind + "}");
  return lines.join("\n");
}

/** Every map in the tree, the root included. */
export function allMaps(map: HexMap): HexMap[] {
  const out = [map];
  for (const c of Object.values(map.children ?? {})) out.push(...allMaps(c));
  return out;
}

/**
 * Make a sub-map that zooms into one hex. `ratio` sub-hexes fit across the parent hex.
 * The sub-map covers the parent hex plus a ring of its neighbours, and starts painted
 * with whatever parent terrain lies under each sub-hex.
 */
export function makeChildMap(parent: HexMap, col: number, row: number, ratio: number): HexMap {
  ratio = Math.max(2, Math.min(40, Math.round(ratio)));
  const cols = Math.ceil((2 * ratio) / 1.5) + 3;
  const rows = ratio + 3;
  const child: HexMap = {
    version: 1,
    name: `${parent.name} ${hexId(col, row, parent)}`,
    cols, rows,
    hexKm: +(parent.hexKm / ratio).toFixed(3),
    ratio,
    terrains: parent.terrains.map((t) => ({ ...t })),
    terrain: [],
    features: {},
    view: { showGrid: true, showNumbers: true, showLabels: true },
  };
  const [pcx, pcy] = hexCenter(col, row);
  const [w, h] = mapSize(child);
  const fill = parent.terrain[row][col];
  for (let r = 0; r < rows; r++) {
    const line: string[] = [];
    for (let c = 0; c < cols; c++) {
      const [x, y] = hexCenter(c, r);
      const px = pcx + (x - w / 2) / ratio, py = pcy + (y - h / 2) / ratio;
      const ph = pixelToHex(px, py, parent);
      line.push(ph ? parent.terrain[ph[1]][ph[0]] : fill);
    }
    child.terrain.push(line);
  }
  return child;
}

function clampInt(v: any, lo: number, hi: number, d: number) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
}

export function cleanFeature(f: HexFeature): HexFeature | undefined {
  const out: HexFeature = {};
  for (const k of ["icon", "label", "link", "notes", "color"] as const) {
    const v = f[k];
    if (typeof v === "string" && v.trim() !== "") out[k] = k === "notes" ? v : v.trim();
  }
  return Object.keys(out).length ? out : undefined;
}

// ---------- coordinates (flat-top hexes, odd columns pushed down) ----------

export const SQRT3 = Math.sqrt(3);
/** world-space radius of one hex (centre to corner) */
export const HEX = 32;

export function hexId(col: number, row: number, map: HexMap): string {
  const w = Math.max(2, String(Math.max(map.cols, map.rows)).length);
  return String(col + 1).padStart(w, "0") + String(row + 1).padStart(w, "0");
}

export function parseHexId(id: string, map: HexMap): [number, number] | null {
  const w = Math.max(2, String(Math.max(map.cols, map.rows)).length);
  if (id.length !== w * 2) return null;
  const c = parseInt(id.slice(0, w), 10) - 1;
  const r = parseInt(id.slice(w), 10) - 1;
  if (!(c >= 0 && r >= 0 && c < map.cols && r < map.rows)) return null;
  return [c, r];
}

export function hexCenter(col: number, row: number): [number, number] {
  const x = HEX + col * HEX * 1.5;
  const y = (SQRT3 / 2) * HEX + SQRT3 * HEX * (row + 0.5 * (col & 1));
  return [x, y];
}

export function mapSize(map: HexMap): [number, number] {
  const w = HEX * 2 + (map.cols - 1) * HEX * 1.5;
  const h = SQRT3 * HEX * (map.rows + (map.cols > 1 ? 0.5 : 0));
  return [w, h];
}

export function hexCorners(cx: number, cy: number, r = HEX): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

export function pixelToHex(x: number, y: number, map: HexMap): [number, number] | null {
  const px = x - HEX;
  const py = y - (SQRT3 / 2) * HEX;
  const q = ((2 / 3) * px) / HEX;
  const r = ((-1 / 3) * px + (SQRT3 / 3) * py) / HEX;
  // cube round
  let rx = Math.round(q), rz = Math.round(r), ry = Math.round(-q - r);
  const dx = Math.abs(rx - q), dz = Math.abs(rz - r), dy = Math.abs(ry - (-q - r));
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy <= dz) rz = -rx - ry;
  const col = rx;
  const row = rz + (rx - (rx & 1)) / 2;
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
  return [col, row];
}

const AXIAL_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

export function neighbors(col: number, row: number, map: HexMap): [number, number][] {
  const q = col, r = row - (col - (col & 1)) / 2;
  const out: [number, number][] = [];
  for (const [dq, dr] of AXIAL_DIRS) {
    const nq = q + dq, nr = r + dr;
    const c = nq, rr = nr + (nq - (nq & 1)) / 2;
    if (c >= 0 && rr >= 0 && c < map.cols && rr < map.rows) out.push([c, rr]);
  }
  return out;
}

/** All hexes within `radius` steps of (col,row). radius 0 = just the hex. */
export function hexesInRadius(col: number, row: number, radius: number, map: HexMap): [number, number][] {
  const seen = new Set<string>([`${col},${row}`]);
  let frontier: [number, number][] = [[col, row]];
  const out: [number, number][] = [[col, row]];
  for (let i = 0; i < radius; i++) {
    const next: [number, number][] = [];
    for (const [c, r] of frontier) for (const n of neighbors(c, r, map)) {
      const k = `${n[0]},${n[1]}`;
      if (!seen.has(k)) { seen.add(k); next.push(n); out.push(n); }
    }
    frontier = next;
  }
  return out;
}

export function floodFill(map: HexMap, col: number, row: number, to: string): number {
  const from = map.terrain[row][col];
  if (from === to) return 0;
  const stack: [number, number][] = [[col, row]];
  let n = 0;
  while (stack.length) {
    const [c, r] = stack.pop()!;
    if (map.terrain[r][c] !== from) continue;
    map.terrain[r][c] = to;
    n++;
    for (const nb of neighbors(c, r, map)) if (map.terrain[nb[1]][nb[0]] === from) stack.push(nb);
  }
  return n;
}

export function resizeMap(map: HexMap, cols: number, rows: number) {
  const fill = map.terrains[0]?.id ?? "plains";
  // features are keyed by number; re-key them because the number width can change
  const feats: [number, number, HexFeature][] = [];
  for (const [k, f] of Object.entries(map.features)) {
    const p = parseHexId(k, map);
    if (p) feats.push([p[0], p[1], f]);
  }
  const terrain: string[][] = [];
  for (let r = 0; r < rows; r++) {
    terrain.push(Array.from({ length: cols }, (_, c) => map.terrain[r]?.[c] ?? fill));
  }
  map.cols = cols;
  map.rows = rows;
  map.terrain = terrain;
  map.features = {};
  for (const [c, r, f] of feats) if (c < cols && r < rows) map.features[hexId(c, r, map)] = f;
}

/** Small deterministic hash so glyph jitter stays put between redraws. */
export function hash2(a: number, b: number, s = 0): number {
  let h = (a * 374761393 + b * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
