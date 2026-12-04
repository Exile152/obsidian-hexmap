// Map symbols from game-icons.net (CC BY 3.0), drawn from their SVG paths so they stay sharp at any zoom.

import { GI, PLACE_ICONS, TERRAIN_SYMBOLS } from "./gameicons";

export interface IconDef { id: string; name: string }

export const ICONS: IconDef[] = PLACE_ICONS.map(([id, name]) => ({ id, name }));
export const ICON_BY_ID: Record<string, IconDef> = Object.fromEntries(ICONS.map((i) => [i.id, i]));
export { TERRAIN_SYMBOLS };

/** ids used by version 0.1, mapped to the game-icons names */
export const OLD_ICON_IDS: Record<string, string> = {
  village: "village", town: "medieval-village-01", castle: "elven-castle", ruin: "castle-ruins",
  cylinder: "round-silo", church: "church", tower: "stone-tower", camp: "camping-tent",
  cave: "cave-entrance", mine: "gold-mine", bunker: "modern-city", flag: "flying-flag",
  poi: "falling-star", skull: "death-skull",
};
export const OLD_GLYPHS: Record<string, string> = {
  waves: "waves", grass: "grass", farm: "wheat", forest: "forest", pines: "pine-tree", jungle: "jungle",
  hills: "hills", mountains: "peaks", swamp: "reed", dunes: "cactus", cracks: "dead-wood",
  snow: "snowflake-1", ruins: "ancient-ruins",
};

const cache = new Map<string, Path2D>();
function path(id: string): Path2D | null {
  let p = cache.get(id);
  if (p) return p;
  const d = GI[id];
  if (!d) return null;
  p = new Path2D(d);
  cache.set(id, p);
  return p;
}

export const INK = "#2b2520";
export const HALO = "#f4efe3";

/**
 * Draw a symbol centred at (x,y) inside a box of size s.
 * halo: light outline so the symbol reads on any terrain colour.
 */
export function drawSymbol(g: CanvasRenderingContext2D, id: string, x: number, y: number, s: number,
  fill = INK, halo: string | null = HALO, alpha = 1) {
  const p = path(id);
  if (!p) return;
  const k = s / 512;
  g.save();
  g.globalAlpha = alpha;
  g.translate(x - s / 2, y - s / 2);
  g.scale(k, k);
  if (halo) {
    g.lineJoin = "round";
    g.strokeStyle = halo;
    g.lineWidth = 44;
    g.stroke(p);
  }
  g.fillStyle = fill;
  g.fill(p);
  g.restore();
}

export function drawIcon(g: CanvasRenderingContext2D, id: string, x: number, y: number, s: number, color?: string) {
  drawSymbol(g, OLD_ICON_IDS[id] ?? id, x, y, s, color || INK, HALO);
}
