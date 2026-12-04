"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/main.ts
var main_exports = {};
__export(main_exports, {
  default: () => HexmapPlugin
});
module.exports = __toCommonJS(main_exports);
var import_obsidian = require("obsidian");

// src/model.ts
var DEFAULT_TERRAINS = [
  { id: "ocean", name: "Oceano", color: "#5b86b0", glyph: "waves" },
  { id: "water", name: "Lago / \xE1gua rasa", color: "#86b2cf", glyph: "waves" },
  { id: "plains", name: "Plan\xEDcie", color: "#c9cf8a", glyph: "grass" },
  { id: "farm", name: "Campos cultivados", color: "#dccd8e", glyph: "farm" },
  { id: "forest", name: "Floresta", color: "#7fa267", glyph: "forest" },
  { id: "pines", name: "Pinheiral", color: "#5f8a5c", glyph: "pines" },
  { id: "jungle", name: "Mata fechada", color: "#4f7d4a", glyph: "jungle" },
  { id: "hills", name: "Colinas", color: "#b9b277", glyph: "hills" },
  { id: "mountains", name: "Montanhas", color: "#a89c86", glyph: "mountains" },
  { id: "swamp", name: "P\xE2ntano", color: "#8a9b72", glyph: "swamp" },
  { id: "desert", name: "Deserto", color: "#e3cf9b", glyph: "dunes" },
  { id: "badlands", name: "Ermo", color: "#c4a07a", glyph: "cracks" },
  { id: "snow", name: "Neve / geleira", color: "#eef1f3", glyph: "snow" },
  { id: "ruins", name: "Ru\xEDnas antigas", color: "#a9a49a", glyph: "ruins" }
];
function newMap(name, cols, rows, hexKm, fill = "plains") {
  return {
    version: 1,
    name,
    cols,
    rows,
    hexKm,
    terrains: DEFAULT_TERRAINS.map((t) => ({ ...t })),
    terrain: Array.from({ length: rows }, () => Array.from({ length: cols }, () => fill)),
    features: {},
    view: { showGrid: true, showNumbers: true, showLabels: true }
  };
}
function parseMap(text, fallbackName = "Mapa") {
  if (!text.trim()) return newMap(fallbackName, 40, 30, 15);
  const raw = JSON.parse(text);
  const cols = clampInt(raw.cols, 1, 400, 40);
  const rows = clampInt(raw.rows, 1, 400, 30);
  const terrains = Array.isArray(raw.terrains) && raw.terrains.length ? raw.terrains.map((t, i) => ({
    id: String(t.id ?? `t${i}`),
    name: String(t.name ?? t.id ?? `Terreno ${i}`),
    color: String(t.color ?? "#cccccc"),
    glyph: t.glyph ?? "none"
  })) : DEFAULT_TERRAINS.map((t) => ({ ...t }));
  const fill = terrains[0].id;
  const terrain = [];
  for (let r = 0; r < rows; r++) {
    const src = Array.isArray(raw.terrain?.[r]) ? raw.terrain[r] : [];
    terrain.push(Array.from({ length: cols }, (_, c) => typeof src[c] === "string" ? src[c] : fill));
  }
  const features = {};
  if (raw.features && typeof raw.features === "object") {
    for (const [k, v] of Object.entries(raw.features)) {
      if (v && typeof v === "object") features[k] = cleanFeature(v) ?? {};
      if (!Object.keys(features[k] ?? {}).length) delete features[k];
    }
  }
  return {
    version: 1,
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
      showLabels: raw.view?.showLabels ?? true
    }
  };
}
function serializeMap(map) {
  const head = {
    version: map.version,
    name: map.name,
    cols: map.cols,
    rows: map.rows,
    hexKm: map.hexKm,
    view: map.view
  };
  const lines = [];
  lines.push("{");
  for (const [k, v] of Object.entries(head)) lines.push(`  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  lines.push(`  "terrains": [`);
  lines.push(map.terrains.map((t) => "    " + JSON.stringify(t)).join(",\n"));
  lines.push(`  ],`);
  lines.push(`  "terrain": [`);
  lines.push(map.terrain.map((row) => "    " + JSON.stringify(row)).join(",\n"));
  lines.push(`  ],`);
  const keys = Object.keys(map.features).sort();
  lines.push(`  "features": {`);
  lines.push(keys.map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(map.features[k])}`).join(",\n"));
  lines.push(`  }`);
  lines.push("}");
  return lines.join("\n") + "\n";
}
function clampInt(v, lo, hi, d) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
}
function cleanFeature(f) {
  const out = {};
  for (const k of ["icon", "label", "link", "notes", "color"]) {
    const v = f[k];
    if (typeof v === "string" && v.trim() !== "") out[k] = k === "notes" ? v : v.trim();
  }
  return Object.keys(out).length ? out : void 0;
}
var SQRT3 = Math.sqrt(3);
var HEX = 32;
function hexId(col, row, map) {
  const w = Math.max(2, String(Math.max(map.cols, map.rows)).length);
  return String(col + 1).padStart(w, "0") + String(row + 1).padStart(w, "0");
}
function parseHexId(id, map) {
  const w = Math.max(2, String(Math.max(map.cols, map.rows)).length);
  if (id.length !== w * 2) return null;
  const c = parseInt(id.slice(0, w), 10) - 1;
  const r = parseInt(id.slice(w), 10) - 1;
  if (!(c >= 0 && r >= 0 && c < map.cols && r < map.rows)) return null;
  return [c, r];
}
function hexCenter(col, row) {
  const x = HEX + col * HEX * 1.5;
  const y = SQRT3 / 2 * HEX + SQRT3 * HEX * (row + 0.5 * (col & 1));
  return [x, y];
}
function mapSize(map) {
  const w = HEX * 2 + (map.cols - 1) * HEX * 1.5;
  const h = SQRT3 * HEX * (map.rows + (map.cols > 1 ? 0.5 : 0));
  return [w, h];
}
function hexCorners(cx, cy, r = HEX) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 3 * i;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}
function pixelToHex(x, y, map) {
  const px = x - HEX;
  const py = y - SQRT3 / 2 * HEX;
  const q = 2 / 3 * px / HEX;
  const r = (-1 / 3 * px + SQRT3 / 3 * py) / HEX;
  let rx = Math.round(q), rz = Math.round(r), ry = Math.round(-q - r);
  const dx = Math.abs(rx - q), dz = Math.abs(rz - r), dy = Math.abs(ry - (-q - r));
  if (dx > dy && dx > dz) rx = -ry - rz;
  else if (dy <= dz) rz = -rx - ry;
  const col = rx;
  const row = rz + (rx - (rx & 1)) / 2;
  if (col < 0 || row < 0 || col >= map.cols || row >= map.rows) return null;
  return [col, row];
}
var AXIAL_DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
function neighbors(col, row, map) {
  const q = col, r = row - (col - (col & 1)) / 2;
  const out = [];
  for (const [dq, dr] of AXIAL_DIRS) {
    const nq = q + dq, nr = r + dr;
    const c = nq, rr = nr + (nq - (nq & 1)) / 2;
    if (c >= 0 && rr >= 0 && c < map.cols && rr < map.rows) out.push([c, rr]);
  }
  return out;
}
function hexesInRadius(col, row, radius, map) {
  const seen = /* @__PURE__ */ new Set([`${col},${row}`]);
  let frontier = [[col, row]];
  const out = [[col, row]];
  for (let i = 0; i < radius; i++) {
    const next = [];
    for (const [c, r] of frontier) for (const n of neighbors(c, r, map)) {
      const k = `${n[0]},${n[1]}`;
      if (!seen.has(k)) {
        seen.add(k);
        next.push(n);
        out.push(n);
      }
    }
    frontier = next;
  }
  return out;
}
function floodFill(map, col, row, to) {
  const from = map.terrain[row][col];
  if (from === to) return 0;
  const stack = [[col, row]];
  let n = 0;
  while (stack.length) {
    const [c, r] = stack.pop();
    if (map.terrain[r][c] !== from) continue;
    map.terrain[r][c] = to;
    n++;
    for (const nb of neighbors(c, r, map)) if (map.terrain[nb[1]][nb[0]] === from) stack.push(nb);
  }
  return n;
}
function resizeMap(map, cols, rows) {
  const fill = map.terrains[0]?.id ?? "plains";
  const feats = [];
  for (const [k, f] of Object.entries(map.features)) {
    const p = parseHexId(k, map);
    if (p) feats.push([p[0], p[1], f]);
  }
  const terrain = [];
  for (let r = 0; r < rows; r++) {
    terrain.push(Array.from({ length: cols }, (_, c) => map.terrain[r]?.[c] ?? fill));
  }
  map.cols = cols;
  map.rows = rows;
  map.terrain = terrain;
  map.features = {};
  for (const [c, r, f] of feats) if (c < cols && r < rows) map.features[hexId(c, r, map)] = f;
}
function hash2(a, b, s = 0) {
  let h = a * 374761393 + b * 668265263 + s * 2147483647 | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

// src/icons.ts
var INK = "#2b2520";
function house(g, x, y, w, h, fill) {
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.lineTo(x - w / 2, y - h * 0.55);
  g.lineTo(x, y - h);
  g.lineTo(x + w / 2, y - h * 0.55);
  g.lineTo(x + w / 2, y);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.stroke();
}
function tower(g, x, y, w, h, fill) {
  const m = w / 3;
  g.beginPath();
  g.moveTo(x - w / 2, y);
  g.lineTo(x - w / 2, y - h);
  g.lineTo(x - w / 2 + m * 0.8, y - h);
  g.lineTo(x - w / 2 + m * 0.8, y - h + m * 0.6);
  g.lineTo(x - m * 0.4, y - h + m * 0.6);
  g.lineTo(x - m * 0.4, y - h);
  g.lineTo(x + m * 0.4, y - h);
  g.lineTo(x + m * 0.4, y - h + m * 0.6);
  g.lineTo(x + w / 2 - m * 0.8, y - h + m * 0.6);
  g.lineTo(x + w / 2 - m * 0.8, y - h);
  g.lineTo(x + w / 2, y - h);
  g.lineTo(x + w / 2, y);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  g.stroke();
}
var ICONS = [
  {
    id: "village",
    name: "Aldeia",
    draw(g, s, fill) {
      house(g, -s * 0.28, s * 0.22, s * 0.36, s * 0.42, fill);
      house(g, s * 0.22, s * 0.3, s * 0.4, s * 0.48, fill);
      house(g, -s * 0.02, -s * 0.05, s * 0.34, s * 0.4, fill);
    }
  },
  {
    id: "town",
    name: "Vila / cidade",
    draw(g, s, fill) {
      tower(g, -s * 0.32, s * 0.32, s * 0.26, s * 0.62, fill);
      tower(g, s * 0.32, s * 0.32, s * 0.26, s * 0.62, fill);
      g.beginPath();
      g.rect(-s * 0.2, -s * 0.05, s * 0.4, s * 0.37);
      g.fillStyle = fill;
      g.fill();
      g.stroke();
      house(g, 0, -s * 0.05, s * 0.3, s * 0.32, fill);
    }
  },
  {
    id: "castle",
    name: "Castelo / forte",
    draw(g, s, fill) {
      tower(g, -s * 0.3, s * 0.35, s * 0.28, s * 0.7, fill);
      tower(g, s * 0.3, s * 0.35, s * 0.28, s * 0.7, fill);
      tower(g, 0, s * 0.35, s * 0.36, s * 0.92, fill);
      g.beginPath();
      g.moveTo(-s * 0.07, s * 0.35);
      g.lineTo(-s * 0.07, s * 0.18);
      g.arc(0, s * 0.18, s * 0.07, Math.PI, 0);
      g.lineTo(s * 0.07, s * 0.35);
      g.fillStyle = INK;
      g.fill();
    }
  },
  {
    id: "ruin",
    name: "Ru\xEDna",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-s * 0.42, s * 0.32);
      g.lineTo(-s * 0.42, -s * 0.2);
      g.lineTo(-s * 0.3, -s * 0.3);
      g.lineTo(-s * 0.22, -s * 0.12);
      g.lineTo(-s * 0.22, s * 0.32);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(s * 0, s * 0.32);
      g.lineTo(s * 0, -s * 0.38);
      g.lineTo(s * 0.12, -s * 0.28);
      g.lineTo(s * 0.2, -s * 0.42);
      g.lineTo(s * 0.2, s * 0.32);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(s * 0.32, s * 0.32);
      g.lineTo(s * 0.32, s * 0.05);
      g.lineTo(s * 0.44, -s * 0.02);
      g.lineTo(s * 0.44, s * 0.32);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(-s * 0.5, s * 0.34);
      g.lineTo(s * 0.5, s * 0.34);
      g.stroke();
      g.fillStyle = INK;
      for (const [x, y] of [[-s * 0.12, s * 0.28], [s * 0.26, s * 0.3], [-s * 0.5, s * 0.28]]) {
        g.fillRect(x, y, s * 0.06, s * 0.05);
      }
    }
  },
  {
    id: "cylinder",
    name: "Igreja-cilindro",
    draw(g, s, fill) {
      const w = s * 0.36, top = -s * 0.32, bot = s * 0.36, ry = s * 0.1;
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-w, top);
      g.lineTo(-w, bot);
      g.ellipse(0, bot, w, ry, 0, Math.PI, 0, true);
      g.lineTo(w, top);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.ellipse(0, top, w, ry, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.ellipse(0, s * 0.02, w, ry, 0, 0, Math.PI);
      g.stroke();
      g.beginPath();
      g.moveTo(-s * 0.08, bot + ry * 0.9);
      g.lineTo(-s * 0.08, s * 0.2);
      g.arc(0, s * 0.2, s * 0.08, Math.PI, 0);
      g.lineTo(s * 0.08, bot + ry * 0.9);
      g.fillStyle = INK;
      g.fill();
      g.beginPath();
      g.moveTo(0, top);
      g.lineTo(0, -s * 0.62);
      g.moveTo(-s * 0.1, -s * 0.5);
      g.lineTo(s * 0.1, -s * 0.5);
      g.stroke();
    }
  },
  {
    id: "church",
    name: "Igreja / templo",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.rect(-s * 0.38, -s * 0.02, s * 0.5, s * 0.36);
      g.fill();
      g.stroke();
      house(g, -s * 0.13, -s * 0.02, s * 0.5, s * 0.26, fill);
      tower(g, s * 0.26, s * 0.34, s * 0.22, s * 0.62, fill);
      g.beginPath();
      g.moveTo(s * 0.26, -s * 0.28);
      g.lineTo(s * 0.26, -s * 0.52);
      g.moveTo(s * 0.17, -s * 0.43);
      g.lineTo(s * 0.35, -s * 0.43);
      g.stroke();
    }
  },
  {
    id: "tower",
    name: "Torre",
    draw(g, s, fill) {
      tower(g, 0, s * 0.4, s * 0.36, s * 0.95, fill);
      g.fillStyle = INK;
      g.fillRect(-s * 0.04, -s * 0.2, s * 0.08, s * 0.14);
    }
  },
  {
    id: "camp",
    name: "Acampamento",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-s * 0.42, s * 0.32);
      g.lineTo(0, -s * 0.36);
      g.lineTo(s * 0.42, s * 0.32);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(0, -s * 0.36);
      g.lineTo(-s * 0.1, s * 0.32);
      g.lineTo(s * 0.1, s * 0.32);
      g.closePath();
      g.fillStyle = INK;
      g.fill();
      g.beginPath();
      g.moveTo(0, -s * 0.36);
      g.lineTo(-s * 0.08, -s * 0.5);
      g.moveTo(0, -s * 0.36);
      g.lineTo(s * 0.08, -s * 0.5);
      g.stroke();
    }
  },
  {
    id: "cave",
    name: "Caverna / covil",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-s * 0.48, s * 0.32);
      g.quadraticCurveTo(-s * 0.3, -s * 0.5, s * 0.1, -s * 0.38);
      g.quadraticCurveTo(s * 0.5, -s * 0.2, s * 0.48, s * 0.32);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(-s * 0.2, s * 0.32);
      g.quadraticCurveTo(-s * 0.18, -s * 0.12, s * 0.04, -s * 0.1);
      g.quadraticCurveTo(s * 0.22, -s * 0.06, s * 0.2, s * 0.32);
      g.closePath();
      g.fillStyle = INK;
      g.fill();
    }
  },
  {
    id: "mine",
    name: "Mina",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-s * 0.4, s * 0.34);
      g.lineTo(-s * 0.4, -s * 0.1);
      g.lineTo(0, -s * 0.36);
      g.lineTo(s * 0.4, -s * 0.1);
      g.lineTo(s * 0.4, s * 0.34);
      g.closePath();
      g.fill();
      g.stroke();
      g.save();
      g.lineWidth *= 1.6;
      g.beginPath();
      g.moveTo(-s * 0.2, s * 0.24);
      g.lineTo(s * 0.18, -s * 0.12);
      g.moveTo(s * 0.2, s * 0.24);
      g.lineTo(-s * 0.18, -s * 0.12);
      g.stroke();
      g.restore();
    }
  },
  {
    id: "bunker",
    name: "Ru\xEDna do mundo antigo",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-s * 0.3, s * 0.36);
      g.lineTo(-s * 0.3, -s * 0.42);
      g.lineTo(-s * 0.05, -s * 0.42);
      g.lineTo(s * 0.02, -s * 0.25);
      g.lineTo(s * 0.12, -s * 0.32);
      g.lineTo(s * 0.12, s * 0.36);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.rect(s * 0.12, -s * 0.05, s * 0.26, s * 0.41);
      g.fill();
      g.stroke();
      g.fillStyle = INK;
      for (let yy = -0.3; yy < 0.3; yy += 0.16) for (const xx of [-0.22, -0.08]) g.fillRect(s * xx, s * yy, s * 0.07, s * 0.07);
      g.fillRect(s * 0.2, s * 0.04, s * 0.1, s * 0.06);
    }
  },
  {
    id: "flag",
    name: "Base de fac\xE7\xE3o",
    draw(g, s, fill) {
      g.save();
      g.lineWidth *= 1.3;
      g.beginPath();
      g.moveTo(-s * 0.25, s * 0.42);
      g.lineTo(-s * 0.25, -s * 0.48);
      g.stroke();
      g.restore();
      g.beginPath();
      g.moveTo(-s * 0.25, -s * 0.46);
      g.lineTo(s * 0.4, -s * 0.3);
      g.lineTo(-s * 0.25, -s * 0.1);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.stroke();
      g.beginPath();
      g.ellipse(-s * 0.25, s * 0.42, s * 0.18, s * 0.06, 0, 0, Math.PI * 2);
      g.fillStyle = INK;
      g.fill();
    }
  },
  {
    id: "poi",
    name: "Ponto de interesse",
    draw(g, s, fill) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const r = i % 2 ? s * 0.18 : s * 0.42;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      g.fillStyle = fill;
      g.fill();
      g.stroke();
    }
  },
  {
    id: "skull",
    name: "Perigo",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.arc(0, -s * 0.08, s * 0.32, Math.PI * 0.8, Math.PI * 2.2);
      g.lineTo(s * 0.18, s * 0.34);
      g.lineTo(-s * 0.18, s * 0.34);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = INK;
      g.beginPath();
      g.arc(-s * 0.12, -s * 0.06, s * 0.08, 0, Math.PI * 2);
      g.arc(s * 0.12, -s * 0.06, s * 0.08, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(0, s * 0.04);
      g.lineTo(-s * 0.04, s * 0.13);
      g.lineTo(s * 0.04, s * 0.13);
      g.fill();
    }
  }
];
var ICON_BY_ID = Object.fromEntries(ICONS.map((i) => [i.id, i]));
function drawIcon(g, id, x, y, s, fill = "#f4efe3") {
  const def = ICON_BY_ID[id];
  if (!def) return;
  g.save();
  g.translate(x, y);
  g.lineJoin = "round";
  g.lineCap = "round";
  g.strokeStyle = INK;
  g.lineWidth = Math.max(1, s * 0.06);
  def.draw(g, s, fill);
  g.restore();
}

// src/render.ts
var INK2 = "#2b2520";
function render(g, map, o) {
  const { zoom, panX, panY, dpr } = o;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = o.background ?? "#d9d2c3";
  g.fillRect(0, 0, o.width * dpr, o.height * dpr);
  g.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * panX, dpr * panY);
  const x0 = -panX / zoom - HEX * 2, y0 = -panY / zoom - HEX * 2;
  const x1 = (o.width - panX) / zoom + HEX * 2, y1 = (o.height - panY) / zoom + HEX * 2;
  const c0 = Math.max(0, Math.floor((x0 - HEX) / (HEX * 1.5)));
  const c1 = Math.min(map.cols - 1, Math.ceil((x1 - HEX) / (HEX * 1.5)));
  const r0 = Math.max(0, Math.floor(y0 / (SQRT3 * HEX)) - 1);
  const r1 = Math.min(map.rows - 1, Math.ceil(y1 / (SQRT3 * HEX)));
  drawMapLayers(g, map, c0, c1, r0, r1, zoom, o.linkExists);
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
function renderFull(map, scale = 2, linkExists) {
  const [w, h] = mapSize(map);
  const pad = 8;
  const cv = document.createElement("canvas");
  cv.width = Math.ceil((w + pad * 2) * scale);
  cv.height = Math.ceil((h + pad * 2) * scale);
  const g = cv.getContext("2d");
  g.setTransform(scale, 0, 0, scale, pad * scale, pad * scale);
  drawMapLayers(g, map, 0, map.cols - 1, 0, map.rows - 1, scale, linkExists, true);
  return cv;
}
function drawMapLayers(g, map, c0, c1, r0, r1, zoom, linkExists, exporting = false) {
  const tmap = {};
  for (const t of map.terrains) tmap[t.id] = t;
  const view = map.view ?? { showGrid: true, showNumbers: true, showLabels: true };
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const t = tmap[map.terrain[r][c]];
    const [x, y] = hexCenter(c, r);
    hexPath(g, x, y, HEX + 0.6);
    g.fillStyle = t?.color ?? "#ff00ff";
    g.fill();
  }
  if (zoom * HEX > 9) {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const t = tmap[map.terrain[r][c]];
      if (!t || t.glyph === "none") continue;
      const [x, y] = hexCenter(c, r);
      drawGlyph(g, t.glyph, x, y, c, r, t.color);
    }
  }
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
  const labels = [];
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
      g.fillStyle = INK2;
      g.fillText(text, x, ly);
    }
    g.restore();
  }
}
function hexPath(g, x, y, r = HEX) {
  const pts = hexCorners(x, y, r);
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < 6; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath();
}
function shade(hex, amt) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + amt * (amt < 0 ? v : 255 - v))));
  const r = f(n >> 16), gg = f(n >> 8 & 255), b = f(n & 255);
  return `rgb(${r},${gg},${b})`;
}
function scatter(c, r, n, spread, seed) {
  const out = [];
  const base = [[0, 0], [-0.45, -0.3], [0.45, -0.3], [-0.45, 0.32], [0.45, 0.32], [0, -0.55], [0, 0.55]];
  for (let i = 0; i < n; i++) {
    const b = base[i % base.length];
    const jx = (hash2(c, r, seed + i * 2) - 0.5) * 0.28;
    const jy = (hash2(c, r, seed + i * 2 + 1) - 0.5) * 0.22;
    out.push([(b[0] + jx) * HEX * spread, (b[1] + jy) * HEX * spread]);
  }
  return out;
}
function drawGlyph(g, kind, x, y, c, r, color) {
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
        g.moveTo(dx - s * 0.06, dy - s * 0.08);
        g.lineTo(dx - s * 0.02, dy);
        g.moveTo(dx, dy - s * 0.11);
        g.lineTo(dx + s * 0.01, dy);
        g.moveTo(dx + s * 0.07, dy - s * 0.08);
        g.lineTo(dx + s * 0.03, dy);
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
        g.beginPath();
        g.moveTo(-half, yy);
        g.lineTo(half, yy);
        g.stroke();
      }
      g.restore();
      break;
    }
    case "forest":
    case "jungle": {
      const pts = scatter(c, r, kind === "jungle" ? 7 : 5, 0.78, 31).sort((a, b) => a[1] - b[1]);
      for (const [dx, dy] of pts) {
        const tr = s * (kind === "jungle" ? 0.2 : 0.17);
        g.beginPath();
        g.moveTo(dx, dy + tr * 0.6);
        g.lineTo(dx, dy + tr * 1.5);
        g.strokeStyle = darker;
        g.stroke();
        g.beginPath();
        g.arc(dx, dy, tr, 0, Math.PI * 2);
        g.fillStyle = shade(color, kind === "jungle" ? -0.25 : -0.12);
        g.fill();
        g.strokeStyle = darker;
        g.stroke();
        g.beginPath();
        g.arc(dx - tr * 0.3, dy - tr * 0.3, tr * 0.35, 0, Math.PI * 2);
        g.fillStyle = light;
        g.globalAlpha = 0.5;
        g.fill();
        g.globalAlpha = 1;
      }
      break;
    }
    case "pines": {
      const pts = scatter(c, r, 6, 0.78, 41).sort((a, b) => a[1] - b[1]);
      for (const [dx, dy] of pts) {
        const h = s * 0.42, w = s * 0.15;
        g.beginPath();
        g.moveTo(dx, dy - h / 2);
        g.lineTo(dx + w, dy + h / 2);
        g.lineTo(dx - w, dy + h / 2);
        g.closePath();
        g.fillStyle = shade(color, -0.2);
        g.fill();
        g.strokeStyle = darker;
        g.stroke();
        g.beginPath();
        g.moveTo(dx, dy + h / 2);
        g.lineTo(dx, dy + h * 0.68);
        g.stroke();
      }
      break;
    }
    case "hills": {
      for (const [dx, dy] of scatter(c, r, 3, 0.75, 51)) {
        const w = s * 0.3;
        g.beginPath();
        g.moveTo(dx - w, dy + s * 0.08);
        g.quadraticCurveTo(dx, dy - s * 0.32, dx + w, dy + s * 0.08);
        g.fillStyle = shade(color, 0.12);
        g.fill();
        g.stroke();
        g.beginPath();
        g.moveTo(dx + w * 0.15, dy - s * 0.08);
        g.quadraticCurveTo(dx + w * 0.55, dy - s * 0.05, dx + w * 0.7, dy + s * 0.05);
        g.lineWidth = s * 0.03;
        g.stroke();
        g.lineWidth = s * 0.045;
      }
      break;
    }
    case "mountains": {
      const peaks = [
        [0, s * 0.08, 1.1],
        [-s * 0.3, s * 0.3, 0.8],
        [s * 0.3, s * 0.34, 0.75]
      ];
      for (const [dx, dy, k] of peaks) {
        const jx = (hash2(c, r, 61 + dx) - 0.5) * s * 0.12;
        const h = s * 0.55 * k, w = s * 0.34 * k;
        const px = dx + jx, py = dy - h;
        g.beginPath();
        g.moveTo(dx - w + jx, dy);
        g.lineTo(px, py);
        g.lineTo(dx + w + jx, dy);
        g.closePath();
        g.fillStyle = shade(color, 0.25);
        g.fill();
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(dx + w + jx, dy);
        g.lineTo(px + w * 0.1, dy);
        g.closePath();
        g.fillStyle = shade(color, -0.25);
        g.fill();
        g.beginPath();
        g.moveTo(px - w * 0.28, py + h * 0.28);
        g.lineTo(px, py);
        g.lineTo(px + w * 0.28, py + h * 0.28);
        g.lineTo(px + w * 0.08, py + h * 0.2);
        g.lineTo(px - w * 0.05, py + h * 0.3);
        g.closePath();
        g.fillStyle = "#f6f4ef";
        g.fill();
        g.beginPath();
        g.moveTo(dx - w + jx, dy);
        g.lineTo(px, py);
        g.lineTo(dx + w + jx, dy);
        g.strokeStyle = darker;
        g.stroke();
      }
      break;
    }
    case "swamp": {
      for (const [dx, dy] of scatter(c, r, 5, 0.85, 71)) {
        g.beginPath();
        g.moveTo(dx - s * 0.14, dy);
        g.lineTo(dx + s * 0.14, dy);
        g.lineWidth = s * 0.03;
        g.stroke();
        g.beginPath();
        g.moveTo(dx - s * 0.07, dy);
        g.lineTo(dx - s * 0.1, dy - s * 0.12);
        g.moveTo(dx, dy);
        g.lineTo(dx, dy - s * 0.16);
        g.moveTo(dx + s * 0.07, dy);
        g.lineTo(dx + s * 0.1, dy - s * 0.12);
        g.stroke();
      }
      g.globalAlpha = 0.35;
      for (const [dx, dy] of scatter(c, r, 2, 0.6, 77)) {
        g.beginPath();
        g.ellipse(dx, dy + s * 0.15, s * 0.16, s * 0.05, 0, 0, Math.PI * 2);
        g.fillStyle = "#4f7b8c";
        g.fill();
      }
      break;
    }
    case "dunes": {
      for (const [dx, dy] of scatter(c, r, 3, 0.8, 81)) {
        g.beginPath();
        g.moveTo(dx - s * 0.25, dy + s * 0.05);
        g.quadraticCurveTo(dx - s * 0.05, dy - s * 0.12, dx + s * 0.25, dy + s * 0.03);
        g.lineWidth = s * 0.035;
        g.stroke();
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
        g.beginPath();
        g.moveTo(px, py);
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
        g.moveTo(dx - s * 0.12, dy);
        g.quadraticCurveTo(dx, dy - s * 0.07, dx + s * 0.12, dy);
        g.lineWidth = s * 0.03;
        g.stroke();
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

// src/editor.ts
var TOOLS = [
  { id: "select", label: "Selecionar", key: "s", tip: "Clique num hex para editar nome, \xEDcone e nota (S). Duplo clique abre a nota." },
  { id: "paint", label: "Pincel", key: "b", tip: "Pinta terreno arrastando (B). Tamanho 1\u20133." },
  { id: "fill", label: "Balde", key: "f", tip: "Preenche a \xE1rea cont\xEDgua do mesmo terreno (F)." },
  { id: "icon", label: "\xCDcone", key: "i", tip: "Carimba o \xEDcone escolhido (I). Clique de novo no mesmo hex remove." },
  { id: "erase", label: "Apagar", key: "e", tip: "Remove \xEDcone e nome do hex (E). O link e as notas ficam." },
  { id: "pan", label: "Mover", key: "h", tip: "Arrasta o mapa (H). Tamb\xE9m: bot\xE3o do meio, bot\xE3o direito ou espa\xE7o+arrastar." }
];
var GLYPHS = ["none", "waves", "grass", "farm", "forest", "pines", "jungle", "hills", "mountains", "swamp", "dunes", "cracks", "snow", "ruins"];
var MapEditor = class {
  constructor(root, map, host, opts = {}) {
    this.toolButtons = /* @__PURE__ */ new Map();
    this.tool = "paint";
    this.brush = 0;
    this.iconId = "village";
    this.iconColor = "";
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.selected = null;
    this.hover = null;
    this.undoStack = [];
    this.redoStack = [];
    this.pointers = /* @__PURE__ */ new Map();
    this.drag = null;
    this.spaceDown = false;
    this.raf = 0;
    this.fitted = false;
    this.cleanup = [];
    this.root = root;
    this.map = map;
    this.host = host;
    this.readOnly = !!opts.readOnly;
    this.terrainId = map.terrains[2]?.id ?? map.terrains[0].id;
    if (this.readOnly) this.tool = "pan";
    this.build();
  }
  // ---------------------------------------------------------------- public
  setMap(map, keepView = true) {
    this.map = map;
    if (!map.terrains.some((t) => t.id === this.terrainId)) this.terrainId = map.terrains[0].id;
    if (this.selected && (this.selected[0] >= map.cols || this.selected[1] >= map.rows)) this.selected = null;
    if (!keepView) this.fitted = false;
    this.refreshPalettes();
    this.refreshInspector();
    this.requestDraw();
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    for (const f of this.cleanup) f();
    this.root.empty?.();
    this.root.innerHTML = "";
  }
  fit() {
    const r = this.wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const [w, h] = mapSize(this.map);
    this.zoom = Math.min(r.width / (w + 20), r.height / (h + 20));
    this.panX = (r.width - w * this.zoom) / 2;
    this.panY = (r.height - h * this.zoom) / 2;
    this.fitted = true;
    this.requestDraw();
  }
  // ---------------------------------------------------------------- build
  el(tag, cls, parent, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  build() {
    const root = this.root;
    root.innerHTML = "";
    root.classList.add("hexmap-root");
    if (this.readOnly) root.classList.add("hexmap-readonly");
    root.tabIndex = 0;
    if (!this.readOnly) {
      const bar = this.el("div", "hexmap-bar", root);
      const tools = this.el("div", "hexmap-group", bar);
      for (const t of TOOLS) {
        const b = this.el("button", "hexmap-btn", tools, t.label);
        b.title = t.tip;
        b.onclick = () => this.setTool(t.id);
        this.toolButtons.set(t.id, b);
      }
      const sizes = this.el("div", "hexmap-group", bar);
      this.el("span", "hexmap-muted", sizes, "Tamanho");
      for (const n of [0, 1, 2]) {
        const b = this.el("button", "hexmap-btn hexmap-size", sizes, String(n + 1));
        b.dataset.size = String(n);
        b.title = `Pincel de ${[1, 7, 19][n]} hex (tecla ${n + 1})`;
        b.onclick = () => {
          this.brush = n;
          this.refreshToolbar();
        };
      }
      const hist = this.el("div", "hexmap-group", bar);
      this.undoBtn = this.el("button", "hexmap-btn", hist, "\u21B6");
      this.undoBtn.title = "Desfazer (Ctrl+Z)";
      this.undoBtn.onclick = () => this.undo();
      this.redoBtn = this.el("button", "hexmap-btn", hist, "\u21B7");
      this.redoBtn.title = "Refazer (Ctrl+Y)";
      this.redoBtn.onclick = () => this.redo();
      const viewG = this.el("div", "hexmap-group", bar);
      this.toggle(viewG, "Grade", "showGrid");
      this.toggle(viewG, "N\xFAmeros", "showNumbers");
      this.toggle(viewG, "Nomes", "showLabels");
      const right = this.el("div", "hexmap-group hexmap-right", bar);
      const fitB = this.el("button", "hexmap-btn", right, "Enquadrar");
      fitB.title = "Mostrar o mapa inteiro (0)";
      fitB.onclick = () => this.fit();
      const png = this.el("button", "hexmap-btn", right, "Exportar PNG");
      png.title = "Salva um PNG do mapa ao lado do arquivo (sobrescreve o anterior, ent\xE3o mapas do Leaflet continuam funcionando)";
      png.onclick = () => this.exportPng();
      const cfg = this.el("button", "hexmap-btn", right, "Configurar");
      cfg.title = "Nome, tamanho, escala e lista de terrenos";
      cfg.onclick = () => this.openSettings();
    }
    const body = this.el("div", "hexmap-body", root);
    if (!this.readOnly) {
      const side = this.el("div", "hexmap-side", body);
      this.el("div", "hexmap-heading", side, "Terreno");
      this.terrainList = this.el("div", "hexmap-terrains", side);
      this.el("div", "hexmap-heading", side, "\xCDcones");
      this.iconList = this.el("div", "hexmap-icons", side);
      const colorRow = this.el("label", "hexmap-colorrow", side);
      this.el("span", "", colorRow, "Cor do \xEDcone");
      const ci = this.el("input", "", colorRow);
      ci.type = "color";
      ci.value = "#f4efe3";
      ci.oninput = () => {
        this.iconColor = ci.value.toLowerCase() === "#f4efe3" ? "" : ci.value;
        this.refreshPalettes();
      };
      const reset = this.el("button", "hexmap-btn hexmap-small", colorRow, "padr\xE3o");
      reset.onclick = () => {
        ci.value = "#f4efe3";
        this.iconColor = "";
        this.refreshPalettes();
      };
    }
    this.wrap = this.el("div", "hexmap-canvas-wrap", body);
    this.canvas = this.el("canvas", "hexmap-canvas", this.wrap);
    if (!this.readOnly) this.inspector = this.el("div", "hexmap-inspector", body);
    this.status = this.el("div", "hexmap-status", root);
    this.refreshPalettes();
    this.refreshToolbar();
    this.refreshInspector();
    this.bindEvents();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.wrap);
  }
  toggle(parent, label, key) {
    const b = this.el("button", "hexmap-btn", parent, label);
    const sync = () => b.classList.toggle("is-active", !!this.map.view?.[key]);
    b.onclick = () => {
      this.map.view = this.map.view ?? { showGrid: true, showNumbers: true, showLabels: true };
      this.map.view[key] = !this.map.view[key];
      sync();
      this.changed();
    };
    sync();
    this.cleanup.push(() => b.remove());
    b._sync = sync;
  }
  refreshToolbar() {
    for (const [id, b] of this.toolButtons) b.classList.toggle("is-active", id === this.tool);
    this.root.querySelectorAll(".hexmap-size").forEach((b) => b.classList.toggle("is-active", Number(b.dataset.size) === this.brush));
    if (this.undoBtn) this.undoBtn.disabled = !this.undoStack.length;
    if (this.redoBtn) this.redoBtn.disabled = !this.redoStack.length;
    this.wrap && (this.wrap.dataset.tool = this.tool);
  }
  refreshPalettes() {
    if (this.readOnly || !this.terrainList) return;
    this.terrainList.innerHTML = "";
    for (const t of this.map.terrains) {
      const row = this.el("button", "hexmap-terrain", this.terrainList);
      row.classList.toggle("is-active", t.id === this.terrainId);
      const sw = this.el("canvas", "hexmap-swatch", row);
      this.paintSwatch(sw, t.id);
      this.el("span", "", row, t.name);
      row.onclick = () => {
        this.terrainId = t.id;
        if (this.tool !== "paint" && this.tool !== "fill") this.setTool("paint");
        this.refreshPalettes();
      };
    }
    this.iconList.innerHTML = "";
    for (const ic of ICONS) {
      const b = this.el("button", "hexmap-iconbtn", this.iconList);
      b.title = ic.name;
      b.classList.toggle("is-active", ic.id === this.iconId);
      const cv = this.el("canvas", "", b);
      const dpr = window.devicePixelRatio || 1;
      cv.width = 34 * dpr;
      cv.height = 34 * dpr;
      cv.style.width = "34px";
      cv.style.height = "34px";
      const g = cv.getContext("2d");
      g.scale(dpr, dpr);
      drawIcon(g, ic.id, 17, 18, 26, this.iconColor || "#f4efe3");
      b.onclick = () => {
        this.iconId = ic.id;
        this.setTool("icon");
        this.refreshPalettes();
      };
    }
  }
  paintSwatch(cv, terrainId) {
    const dpr = window.devicePixelRatio || 1;
    cv.width = 30 * dpr;
    cv.height = 26 * dpr;
    cv.style.width = "30px";
    cv.style.height = "26px";
    const g = cv.getContext("2d");
    const mini = { ...this.map, cols: 1, rows: 1, terrain: [[terrainId]], features: {}, view: { showGrid: true, showNumbers: false, showLabels: false } };
    const z = 26 / (Math.sqrt(3) * HEX) * 0.98;
    render(g, mini, { zoom: z, panX: 15 - HEX * z, panY: 13 - Math.sqrt(3) / 2 * HEX * z, dpr, width: 30, height: 26, background: "rgba(0,0,0,0)" });
  }
  setTool(t) {
    this.tool = t;
    this.refreshToolbar();
    this.requestDraw();
  }
  // ---------------------------------------------------------------- inspector
  refreshInspector() {
    if (this.readOnly || !this.inspector) return;
    const ins = this.inspector;
    ins.innerHTML = "";
    if (!this.selected) {
      this.el("div", "hexmap-heading", ins, "Hex");
      this.el("p", "hexmap-muted", ins, "Use Selecionar (S) e clique num hex para dar nome, \xEDcone, link para nota e anota\xE7\xF5es do mestre.");
      this.el("p", "hexmap-muted", ins, `Escala: 1 hex = ${this.map.hexKm} km. Passe o mouse para ver a dist\xE2ncia at\xE9 o hex selecionado.`);
      return;
    }
    const [c, r] = this.selected;
    const id = hexId(c, r, this.map);
    const f = this.map.features[id] ?? {};
    this.el("div", "hexmap-heading", ins, `Hex ${id}`);
    const field = (label2) => {
      const l = this.el("label", "hexmap-field", ins);
      this.el("span", "", l, label2);
      return l;
    };
    const terr = this.el("select", "", field("Terreno"));
    for (const t of this.map.terrains) {
      const o = this.el("option", "", terr, t.name);
      o.value = t.id;
    }
    terr.value = this.map.terrain[r][c];
    terr.onchange = () => {
      this.snapshot();
      this.map.terrain[r][c] = terr.value;
      this.changed();
    };
    const icon = this.el("select", "", field("\xCDcone"));
    const none = this.el("option", "", icon, "\u2014 nenhum \u2014");
    none.value = "";
    for (const ic of ICONS) {
      const o = this.el("option", "", icon, ic.name);
      o.value = ic.id;
    }
    icon.value = f.icon ?? "";
    icon.onchange = () => this.setFeature(id, { icon: icon.value });
    const colorL = field("Cor do \xEDcone");
    const col = this.el("input", "", colorL);
    col.type = "color";
    col.value = f.color || "#f4efe3";
    col.onchange = () => this.setFeature(id, { color: col.value.toLowerCase() === "#f4efe3" ? "" : col.value });
    const label = this.el("input", "", field("Nome no mapa"));
    label.value = f.label ?? "";
    label.placeholder = "ex.: Darsburg";
    const linkL = field("Nota ligada");
    const linkRow = this.el("div", "hexmap-linkrow", linkL);
    const link = this.el("input", "", linkRow);
    link.value = f.link ?? "";
    link.placeholder = "nome da nota";
    const open = this.el("button", "hexmap-btn", linkRow, "Abrir");
    open.onclick = () => {
      const l = this.map.features[id]?.link;
      if (l) this.host.openLink(l, false);
      syncLink();
    };
    const use = this.el("button", "hexmap-btn hexmap-small", linkL, "");
    use.onclick = () => {
      const lb = this.map.features[id]?.label;
      if (lb) {
        link.value = lb;
        this.setFeature(id, { link: lb });
        syncLink();
      }
    };
    const syncLink = () => {
      const cur = this.map.features[id] ?? {};
      open.disabled = !cur.link;
      open.textContent = cur.link && !this.host.linkExists(cur.link) ? "Criar" : "Abrir";
      open.title = cur.link && !this.host.linkExists(cur.link) ? "A nota ainda n\xE3o existe: cria e abre" : "Abrir a nota";
      use.textContent = `Ligar a \u201C${cur.label ?? ""}\u201D`;
      use.style.display = !cur.link && cur.label ? "" : "none";
    };
    this.liveText(label, id, "label", syncLink);
    this.liveText(link, id, "link", syncLink);
    this.host.attachLinkSuggest?.(link, (v) => {
      link.value = v;
      this.setFeature(id, { link: v });
      syncLink();
    });
    syncLink();
    const notes = this.el("textarea", "", field("Notas do mestre"));
    notes.rows = 5;
    notes.value = f.notes ?? "";
    this.liveText(notes, id, "notes");
    const clear = this.el("button", "hexmap-btn hexmap-danger", ins, "Limpar hex");
    clear.onclick = () => {
      this.snapshot();
      delete this.map.features[id];
      this.changed();
      this.refreshInspector();
    };
  }
  /** text fields: one undo step per focus, save as you type */
  liveText(input, id, key, after) {
    let snapped = false;
    input.onfocus = () => {
      snapped = false;
    };
    input.oninput = () => {
      if (!snapped) {
        this.snapshot();
        snapped = true;
      }
      this.setFeature(id, { [key]: input.value }, false);
      after?.();
    };
    input.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && input.tagName === "INPUT") input.blur();
    };
  }
  setFeature(id, patch, snap = true) {
    if (snap) this.snapshot();
    const merged = cleanFeature({ ...this.map.features[id] ?? {}, ...patch });
    if (merged) this.map.features[id] = merged;
    else delete this.map.features[id];
    this.changed();
  }
  // ---------------------------------------------------------------- settings modal
  openSettings() {
    const overlay = this.el("div", "hexmap-modal-bg", this.root);
    const m = this.el("div", "hexmap-modal", overlay);
    this.el("h3", "", m, "Configurar mapa");
    const field = (label, parent = m) => {
      const l = this.el("label", "hexmap-field", parent);
      this.el("span", "", l, label);
      return l;
    };
    const name = this.el("input", "", field("Nome"));
    name.value = this.map.name;
    const grid = this.el("div", "hexmap-grid3", m);
    const cols = this.el("input", "", field("Colunas", grid));
    cols.type = "number";
    cols.min = "1";
    cols.max = "400";
    cols.value = String(this.map.cols);
    const rows = this.el("input", "", field("Linhas", grid));
    rows.type = "number";
    rows.min = "1";
    rows.max = "400";
    rows.value = String(this.map.rows);
    const km = this.el("input", "", field("km por hex", grid));
    km.type = "number";
    km.min = "0.1";
    km.step = "any";
    km.value = String(this.map.hexKm);
    this.el("p", "hexmap-muted", m, "Diminuir colunas/linhas corta o que estiver fora. Aumentar preenche com o primeiro terreno da lista.");
    this.el("div", "hexmap-heading", m, "Terrenos");
    const list = this.el("div", "hexmap-terrain-edit", m);
    const terrains = this.map.terrains.map((t) => ({ ...t }));
    const drawList = () => {
      list.innerHTML = "";
      terrains.forEach((t, i) => {
        const row = this.el("div", "hexmap-terrain-row", list);
        const nm = this.el("input", "", row);
        nm.value = t.name;
        nm.oninput = () => {
          t.name = nm.value;
        };
        const co = this.el("input", "", row);
        co.type = "color";
        co.value = t.color;
        co.oninput = () => {
          t.color = co.value;
        };
        const gl = this.el("select", "", row);
        for (const k of GLYPHS) {
          const o = this.el("option", "", gl, k);
          o.value = k;
        }
        gl.value = t.glyph;
        gl.onchange = () => {
          t.glyph = gl.value;
        };
        const up = this.el("button", "hexmap-btn hexmap-small", row, "\u2191");
        up.title = "Subir (o primeiro da lista \xE9 o terreno de preenchimento)";
        up.disabled = i === 0;
        up.onclick = () => {
          [terrains[i - 1], terrains[i]] = [terrains[i], terrains[i - 1]];
          drawList();
        };
        const del = this.el("button", "hexmap-btn hexmap-small", row, "\u2715");
        const used = this.map.terrain.some((rw) => rw.includes(t.id));
        del.disabled = terrains.length <= 1;
        del.title = used ? "Em uso: os hexes desse terreno viram o primeiro da lista" : "Remover";
        del.onclick = () => {
          terrains.splice(i, 1);
          drawList();
        };
      });
      const add = this.el("button", "hexmap-btn", list, "+ terreno");
      add.onclick = () => {
        let n = 1;
        while (terrains.some((t) => t.id === `custom${n}`)) n++;
        terrains.push({ id: `custom${n}`, name: `Terreno ${n}`, color: "#999999", glyph: "none" });
        drawList();
      };
    };
    drawList();
    const actions = this.el("div", "hexmap-actions", m);
    const cancel = this.el("button", "hexmap-btn", actions, "Cancelar");
    const ok = this.el("button", "hexmap-btn mod-cta", actions, "Aplicar");
    const close = () => {
      overlay.remove();
      this.root.focus({ preventScroll: true });
    };
    cancel.onclick = close;
    overlay.onclick = (e) => {
      if (e.target === overlay) close();
    };
    m.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === "Escape") close();
    };
    ok.onclick = () => {
      this.snapshot();
      this.map.name = name.value.trim() || this.map.name;
      this.map.hexKm = Number(km.value) || this.map.hexKm;
      const ids = new Set(terrains.map((t) => t.id));
      this.map.terrains = terrains;
      const fill = terrains[0].id;
      for (const row of this.map.terrain) for (let i = 0; i < row.length; i++) if (!ids.has(row[i])) row[i] = fill;
      const nc = Math.max(1, Math.min(400, Math.round(Number(cols.value)) || this.map.cols));
      const nr = Math.max(1, Math.min(400, Math.round(Number(rows.value)) || this.map.rows));
      if (nc !== this.map.cols || nr !== this.map.rows) {
        resizeMap(this.map, nc, nr);
        this.selected = null;
      }
      if (!ids.has(this.terrainId)) this.terrainId = fill;
      close();
      this.changed();
      this.refreshPalettes();
      this.refreshInspector();
    };
    name.focus();
  }
  // ---------------------------------------------------------------- undo
  snapshot() {
    this.undoStack.push(this.capture());
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
    this.refreshToolbar();
  }
  capture() {
    return {
      terrain: this.map.terrain.map((r) => r.slice()),
      features: JSON.parse(JSON.stringify(this.map.features)),
      cols: this.map.cols,
      rows: this.map.rows
    };
  }
  restore(s) {
    this.map.terrain = s.terrain;
    this.map.features = s.features;
    this.map.cols = s.cols;
    this.map.rows = s.rows;
    this.changed();
    this.refreshInspector();
  }
  undo() {
    const s = this.undoStack.pop();
    if (!s) return;
    this.redoStack.push(this.capture());
    this.restore(s);
    this.refreshToolbar();
  }
  redo() {
    const s = this.redoStack.pop();
    if (!s) return;
    this.undoStack.push(this.capture());
    this.restore(s);
    this.refreshToolbar();
  }
  changed() {
    this.requestDraw();
    if (!this.readOnly) this.host.onChange(this.map);
  }
  // ---------------------------------------------------------------- export
  async exportPng() {
    const cv = renderFull(this.map, 2, (l) => this.host.linkExists(l));
    const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
    if (!blob) {
      this.host.notice("N\xE3o consegui gerar o PNG.");
      return;
    }
    await this.host.exportPng(blob, this.map);
  }
  // ---------------------------------------------------------------- input
  toWorld(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return [(clientX - r.left - this.panX) / this.zoom, (clientY - r.top - this.panY) / this.zoom];
  }
  hexAt(clientX, clientY) {
    const [x, y] = this.toWorld(clientX, clientY);
    return pixelToHex(x, y, this.map);
  }
  bindEvents() {
    const cv = this.canvas;
    const on = (t, ev, fn, o) => {
      t.addEventListener(ev, fn, o);
      this.cleanup.push(() => t.removeEventListener(ev, fn, o));
    };
    on(cv, "contextmenu", (e) => e.preventDefault());
    on(cv, "pointerdown", (e) => {
      cv.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.drag = { kind: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, zoom: this.zoom, px: this.panX, py: this.panY };
        return;
      }
      if (this.pointers.size > 2) return;
      const panning = this.tool === "pan" || this.spaceDown || e.button === 1 || e.button === 2;
      if (panning) {
        this.drag = { kind: "pan", sx: e.clientX, sy: e.clientY, px: this.panX, py: this.panY, moved: false };
        return;
      }
      if (e.button !== 0) return;
      const h = this.hexAt(e.clientX, e.clientY);
      if (!h) return;
      if ((e.ctrlKey || e.metaKey) && this.openLinkAt(h, true)) return;
      this.applyTool(h, true);
      if (this.tool === "paint") this.drag = { kind: "paint", last: `${h[0]},${h[1]}` };
    });
    on(cv, "pointermove", (e) => {
      if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const d = this.drag;
      if (d?.kind === "pinch" && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
        const rect = cv.getBoundingClientRect();
        const z = clampZoom(d.zoom * (dist / d.d));
        const wx = (d.cx - rect.left - d.px) / d.zoom, wy = (d.cy - rect.top - d.py) / d.zoom;
        this.zoom = z;
        this.panX = cx - rect.left - wx * z;
        this.panY = cy - rect.top - wy * z;
        this.requestDraw();
        return;
      }
      if (d?.kind === "pan") {
        const dx = e.clientX - d.sx, dy = e.clientY - d.sy;
        if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
        this.panX = d.px + dx;
        this.panY = d.py + dy;
        this.requestDraw();
        return;
      }
      const h = this.hexAt(e.clientX, e.clientY);
      const changedHover = h?.[0] !== this.hover?.[0] || h?.[1] !== this.hover?.[1];
      this.hover = h;
      if (d?.kind === "paint" && h) {
        const k = `${h[0]},${h[1]}`;
        if (k !== d.last) {
          d.last = k;
          this.applyTool(h, false);
        }
      }
      if (changedHover) {
        this.updateStatus();
        this.requestDraw();
      }
    });
    const end = (e) => {
      const d = this.drag;
      this.pointers.delete(e.pointerId);
      if (d?.kind === "pan" && !d.moved && this.readOnly && e.button === 0) {
        const h = this.hexAt(e.clientX, e.clientY);
        if (h) this.openLinkAt(h, e.ctrlKey || e.metaKey);
      }
      if (d?.kind === "pinch" && this.pointers.size === 1) {
        this.drag = null;
        return;
      }
      if (this.pointers.size === 0) this.drag = null;
    };
    on(cv, "pointerup", end);
    on(cv, "pointercancel", end);
    on(cv, "pointerleave", () => {
      if (!this.drag) {
        this.hover = null;
        this.updateStatus();
        this.requestDraw();
      }
    });
    on(cv, "dblclick", (e) => {
      const h = this.hexAt(e.clientX, e.clientY);
      if (h && (this.tool === "select" || this.tool === "pan")) this.openLinkAt(h, e.ctrlKey || e.metaKey);
    });
    on(cv, "wheel", (e) => {
      e.preventDefault();
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 15e-4));
      const z = clampZoom(this.zoom * factor);
      this.panX = mx - (mx - this.panX) / this.zoom * z;
      this.panY = my - (my - this.panY) / this.zoom * z;
      this.zoom = z;
      this.requestDraw();
    }, { passive: false });
    on(this.root, "keydown", (e) => {
      const tgt = e.target;
      if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA" || tgt.tagName === "SELECT")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        this.undo();
        return;
      }
      if (mod && (e.key.toLowerCase() === "y" || e.key.toLowerCase() === "z" && e.shiftKey)) {
        e.preventDefault();
        this.redo();
        return;
      }
      if (mod || e.altKey) return;
      if (e.key === " ") {
        this.spaceDown = true;
        e.preventDefault();
        return;
      }
      if (e.key === "0") {
        this.fit();
        return;
      }
      if (this.readOnly) return;
      const t = TOOLS.find((t2) => t2.key === e.key.toLowerCase());
      if (t) {
        this.setTool(t.id);
        e.preventDefault();
        return;
      }
      if (["1", "2", "3"].includes(e.key)) {
        this.brush = Number(e.key) - 1;
        this.refreshToolbar();
        this.requestDraw();
      }
      if (e.key === "Escape") {
        this.selected = null;
        this.refreshInspector();
        this.requestDraw();
      }
    });
    on(this.root, "keyup", (e) => {
      if (e.key === " ") this.spaceDown = false;
    });
    const refocus = () => {
      const a = document.activeElement;
      if (a && this.root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
      if (this.root.querySelector(".hexmap-modal")) return;
      this.root.focus({ preventScroll: true });
    };
    on(this.root, "click", refocus);
    on(cv, "pointerdown", () => {
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) a.blur();
      refocus();
    });
  }
  openLinkAt(h, newTab) {
    const f = this.map.features[hexId(h[0], h[1], this.map)];
    if (!f?.link) return false;
    this.host.openLink(f.link, newTab);
    return true;
  }
  applyTool(h, first) {
    const [c, r] = h;
    const id = hexId(c, r, this.map);
    switch (this.tool) {
      case "paint": {
        if (first) this.snapshot();
        for (const [cc, rr] of hexesInRadius(c, r, this.brush, this.map)) this.map.terrain[rr][cc] = this.terrainId;
        this.changed();
        break;
      }
      case "fill": {
        const before = this.capture();
        if (floodFill(this.map, c, r, this.terrainId) > 0) {
          this.undoStack.push(before);
          this.redoStack = [];
          this.refreshToolbar();
          this.changed();
        }
        break;
      }
      case "icon": {
        const f = this.map.features[id];
        if (f?.icon === this.iconId && (f.color ?? "") === this.iconColor) this.setFeature(id, { icon: "", color: "" });
        else this.setFeature(id, { icon: this.iconId, color: this.iconColor });
        this.selected = h;
        this.refreshInspector();
        break;
      }
      case "erase": {
        const f = this.map.features[id];
        if (f && (f.icon || f.label)) this.setFeature(id, { icon: "", label: "", color: "" });
        break;
      }
      case "select": {
        this.selected = h;
        this.refreshInspector();
        this.requestDraw();
        break;
      }
    }
  }
  updateStatus() {
    const parts = [];
    const m = this.map;
    parts.push(`${m.name} \xB7 ${m.cols}\xD7${m.rows} \xB7 1 hex = ${m.hexKm} km`);
    if (this.hover) {
      const [c, r] = this.hover;
      const id = hexId(c, r, m);
      const t = m.terrains.find((t2) => t2.id === m.terrain[r][c]);
      const f = m.features[id];
      let s = `${id} ${t?.name ?? ""}`;
      if (f?.label) s += ` \xB7 ${f.label}`;
      if (f?.link) s += ` \xB7 \u2192 ${f.link}`;
      parts.push(s);
      if (this.selected && (this.selected[0] !== c || this.selected[1] !== r)) {
        const d = hexDistance(this.selected, this.hover);
        parts.push(`dist\xE2ncia de ${hexId(...this.selected, m)}: ${d} hex \u2248 ${+(d * m.hexKm).toFixed(1)} km`);
      }
    }
    this.status.textContent = parts.join("   |   ");
  }
  // ---------------------------------------------------------------- draw
  resize() {
    const r = this.wrap.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(r.width * dpr);
    this.canvas.height = Math.round(r.height * dpr);
    this.canvas.style.width = r.width + "px";
    this.canvas.style.height = r.height + "px";
    if (!this.fitted) this.fit();
    this.requestDraw();
  }
  requestDraw() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.draw();
    });
  }
  draw() {
    const r = this.wrap.getBoundingClientRect();
    if (!r.width) return;
    const g = this.canvas.getContext("2d");
    const showBrush = !this.readOnly && this.hover && this.tool === "paint" && !this.drag;
    render(g, this.map, {
      zoom: this.zoom,
      panX: this.panX,
      panY: this.panY,
      dpr: window.devicePixelRatio || 1,
      width: r.width,
      height: r.height,
      selected: this.readOnly ? null : this.selected,
      hover: this.hover,
      brush: showBrush ? hexesInRadius(this.hover[0], this.hover[1], this.brush, this.map) : null,
      linkExists: (l) => this.host.linkExists(l)
    });
    this.updateStatus();
    const f = this.hover && this.map.features[hexId(this.hover[0], this.hover[1], this.map)];
    this.canvas.style.cursor = this.readOnly && f?.link ? "pointer" : "";
  }
};
function clampZoom(z) {
  return Math.max(0.05, Math.min(6, z));
}
function hexDistance(a, b) {
  const toCube = ([c, r]) => {
    const q = c, rr = r - (c - (c & 1)) / 2;
    return [q, rr, -q - rr];
  };
  const A = toCube(a), B = toCube(b);
  return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2]));
}

// src/main.ts
var VIEW_TYPE = "hexmap-view";
var EXT = "hexmap";
var HexmapPlugin = class extends import_obsidian.Plugin {
  async onload() {
    this.registerView(VIEW_TYPE, (leaf) => new HexmapView(leaf, this));
    this.registerExtensions([EXT], VIEW_TYPE);
    this.addRibbonIcon("hexagon", "Novo mapa hex", () => this.newMapDialog());
    this.addCommand({ id: "new-map", name: "Criar novo mapa hex", callback: () => this.newMapDialog() });
    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (file instanceof import_obsidian.TFolder) {
        menu.addItem((i) => i.setTitle("Novo mapa hex").setIcon("hexagon").onClick(() => this.newMapDialog(file)));
      }
    }));
    this.registerMarkdownCodeBlockProcessor("hexmap", (src, el, ctx) => {
      const lines = src.split("\n").map((l) => l.trim()).filter(Boolean);
      let target = "";
      let height = 420;
      for (const l of lines) {
        const m = /^height\s*:\s*(\d+)/i.exec(l);
        if (m) height = Number(m[1]);
        else if (!target) target = l.replace(/^\[\[|\]\]$/g, "").replace(/^!/, "");
      }
      const child = new HexmapEmbed(el, this, target, ctx.sourcePath, height);
      ctx.addChild(child);
    });
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => this.onRename(file, oldPath)));
  }
  async newMapDialog(folder) {
    new NewMapModal(this.app, async (name, cols, rows, km) => {
      const parent = folder ?? this.app.fileManager.getNewFileParent(this.app.workspace.getActiveFile()?.path ?? "");
      let path = (0, import_obsidian.normalizePath)(`${parent.path === "/" ? "" : parent.path + "/"}${name}.${EXT}`);
      let n = 1;
      while (this.app.vault.getAbstractFileByPath(path)) {
        path = (0, import_obsidian.normalizePath)(`${parent.path === "/" ? "" : parent.path + "/"}${name} ${++n}.${EXT}`);
      }
      const file = await this.app.vault.create(path, serializeMap(newMap(name, cols, rows, km)));
      await this.app.workspace.getLeaf(true).openFile(file);
    }).open();
  }
  makeHost(getFile, onChange) {
    const app = this.app;
    return {
      onChange,
      linkExists: (link) => !!app.metadataCache.getFirstLinkpathDest(stripLink(link), getFile()?.path ?? ""),
      openLink: (link, newTab) => {
        app.workspace.openLinkText(stripLink(link), getFile()?.path ?? "", newTab);
      },
      attachLinkSuggest: (input, onPick) => {
        new NoteSuggest(app, input, () => getFile()?.path ?? "", onPick);
      },
      notice: (msg) => new import_obsidian.Notice(msg),
      exportPng: async (blob) => {
        const file = getFile();
        if (!file) return;
        const path = file.path.replace(/\.[^.]+$/, ".png");
        const data = await blob.arrayBuffer();
        const existing = app.vault.getAbstractFileByPath(path);
        if (existing instanceof import_obsidian.TFile) await app.vault.modifyBinary(existing, data);
        else await app.vault.createBinary(path, data);
        new import_obsidian.Notice(`PNG salvo em ${path}`);
      }
    };
  }
  async onRename(file, oldPath) {
    if (!(file instanceof import_obsidian.TFile) || file.extension === EXT) return;
    const oldBase = oldPath.split("/").pop().replace(/\.md$/, "");
    const oldNoExt = oldPath.replace(/\.md$/, "");
    const maps = this.app.vault.getFiles().filter((f) => f.extension === EXT);
    for (const mf of maps) {
      let changed = false;
      await this.app.vault.process(mf, (text) => {
        let map;
        try {
          map = parseMap(text, mf.basename);
        } catch {
          return text;
        }
        for (const f of Object.values(map.features)) {
          if (!f.link) continue;
          const l = stripLink(f.link);
          const [target, sub] = l.split(/(?=[#|])/);
          if (target === oldBase || target === oldNoExt || target === oldPath) {
            if (this.app.metadataCache.getFirstLinkpathDest(target, mf.path)) continue;
            f.link = this.app.metadataCache.fileToLinktext(file, mf.path, true) + (sub ?? "");
            changed = true;
          }
        }
        return changed ? serializeMap(map) : text;
      });
    }
  }
};
function stripLink(l) {
  return l.trim().replace(/^\[\[/, "").replace(/\]\]$/, "");
}
var HexmapView = class extends import_obsidian.TextFileView {
  constructor(leaf, plugin) {
    super(leaf);
    this.editor = null;
    this.map = null;
    this.plugin = plugin;
  }
  getViewType() {
    return VIEW_TYPE;
  }
  getDisplayText() {
    return this.file?.basename ?? "Mapa hex";
  }
  getIcon() {
    return "hexagon";
  }
  getViewData() {
    return this.map ? serializeMap(this.map) : this.data;
  }
  setViewData(data, clear) {
    let map;
    try {
      map = parseMap(data, this.file?.basename ?? "Mapa");
    } catch (e) {
      this.contentEl.empty();
      this.contentEl.createEl("p", { text: `Este arquivo n\xE3o \xE9 um mapa hex v\xE1lido: ${e.message}` });
      this.editor = null;
      return;
    }
    this.map = map;
    if (!this.editor || clear) {
      this.editor?.destroy();
      this.contentEl.empty();
      const host = this.plugin.makeHost(() => this.file, (m) => {
        this.map = m;
        this.requestSave();
      });
      this.editor = new MapEditor(this.contentEl.createDiv(), map, host);
    } else {
      this.editor.setMap(map);
    }
  }
  clear() {
  }
  async onClose() {
    this.editor?.destroy();
    this.editor = null;
  }
};
var HexmapEmbed = class extends import_obsidian.MarkdownRenderChild {
  constructor(el, plugin, target, sourcePath, height) {
    super(el);
    this.plugin = plugin;
    this.target = target;
    this.sourcePath = sourcePath;
    this.height = height;
    this.editor = null;
  }
  file() {
    const app = this.plugin.app;
    const t = this.target.endsWith(`.${EXT}`) ? this.target : `${this.target}.${EXT}`;
    return app.metadataCache.getFirstLinkpathDest(t, this.sourcePath) ?? app.vault.getAbstractFileByPath((0, import_obsidian.normalizePath)(t));
  }
  async onload() {
    await this.draw();
    this.registerEvent(this.plugin.app.vault.on("modify", (f) => {
      if (f.path === this.file()?.path) this.draw();
    }));
  }
  async draw() {
    const file = this.file();
    if (!file) {
      this.containerEl.empty();
      this.containerEl.createEl("p", { text: `Mapa n\xE3o encontrado: ${this.target}`, cls: "hexmap-error" });
      return;
    }
    let map;
    try {
      map = parseMap(await this.plugin.app.vault.cachedRead(file), file.basename);
    } catch (e) {
      this.containerEl.setText(`Mapa inv\xE1lido: ${e.message}`);
      return;
    }
    if (this.editor) {
      this.editor.setMap(map);
      return;
    }
    this.containerEl.empty();
    const box = this.containerEl.createDiv({ cls: "hexmap-embed" });
    box.style.height = `${this.height}px`;
    const host = this.plugin.makeHost(() => this.file(), () => {
    });
    this.editor = new MapEditor(box, map, host, { readOnly: true });
    const open = box.createEl("button", { text: "Editar", cls: "hexmap-btn hexmap-embed-edit" });
    open.onclick = () => this.plugin.app.workspace.getLeaf(true).openFile(file);
  }
  onunload() {
    this.editor?.destroy();
    this.editor = null;
  }
};
var NewMapModal = class extends import_obsidian.Modal {
  constructor(app, done) {
    super(app);
    this.done = done;
  }
  onOpen() {
    const { contentEl } = this;
    this.titleEl.setText("Novo mapa hex");
    let name = "Novo mapa", cols = 40, rows = 30, km = 15;
    new import_obsidian.Setting(contentEl).setName("Nome").addText((t) => {
      t.setValue(name).onChange((v) => name = v);
      t.inputEl.select();
    });
    new import_obsidian.Setting(contentEl).setName("Colunas").addText((t) => t.setValue(String(cols)).onChange((v) => cols = Number(v)));
    new import_obsidian.Setting(contentEl).setName("Linhas").addText((t) => t.setValue(String(rows)).onChange((v) => rows = Number(v)));
    new import_obsidian.Setting(contentEl).setName("km por hex").addText((t) => t.setValue(String(km)).onChange((v) => km = Number(v)));
    new import_obsidian.Setting(contentEl).addButton((b) => b.setButtonText("Criar").setCta().onClick(() => {
      const clean = (n, d) => Number.isFinite(n) && n > 0 ? Math.min(400, Math.round(n)) : d;
      this.close();
      this.done((name || "Novo mapa").replace(/[\\/:*?"<>|]/g, "-"), clean(cols, 40), clean(rows, 30), km > 0 ? km : 15);
    }));
  }
  onClose() {
    this.contentEl.empty();
  }
};
var NoteSuggest = class extends import_obsidian.AbstractInputSuggest {
  constructor(app, input, from, pick) {
    super(app, input);
    this.input = input;
    this.from = from;
    this.pick = pick;
  }
  getSuggestions(q) {
    const s = q.toLowerCase();
    return this.app.vault.getMarkdownFiles().filter((f) => f.path.toLowerCase().includes(s)).sort((a, b) => a.basename.length - b.basename.length).slice(0, 30);
  }
  renderSuggestion(f, el) {
    el.createDiv({ text: f.basename });
    el.createDiv({ text: f.parent?.path ?? "", cls: "hexmap-suggest-path" });
  }
  selectSuggestion(f) {
    const text = this.app.metadataCache.fileToLinktext(f, this.from(), true);
    this.pick(text);
    this.close();
  }
};
