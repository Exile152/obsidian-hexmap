// Map icons, drawn as ink-style vectors so they stay crisp at any zoom and in PNG export.

export interface IconDef {
  id: string;
  name: string;
  draw: (g: CanvasRenderingContext2D, s: number, fill: string) => void;
}

const INK = "#2b2520";

function house(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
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

function tower(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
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

export const ICONS: IconDef[] = [
  {
    id: "village", name: "Aldeia",
    draw(g, s, fill) {
      house(g, -s * 0.28, s * 0.22, s * 0.36, s * 0.42, fill);
      house(g, s * 0.22, s * 0.3, s * 0.4, s * 0.48, fill);
      house(g, -s * 0.02, -s * 0.05, s * 0.34, s * 0.4, fill);
    },
  },
  {
    id: "town", name: "Vila / cidade",
    draw(g, s, fill) {
      tower(g, -s * 0.32, s * 0.32, s * 0.26, s * 0.62, fill);
      tower(g, s * 0.32, s * 0.32, s * 0.26, s * 0.62, fill);
      g.beginPath();
      g.rect(-s * 0.2, -s * 0.05, s * 0.4, s * 0.37);
      g.fillStyle = fill; g.fill(); g.stroke();
      house(g, 0, -s * 0.05, s * 0.3, s * 0.32, fill);
    },
  },
  {
    id: "castle", name: "Castelo / forte",
    draw(g, s, fill) {
      tower(g, -s * 0.3, s * 0.35, s * 0.28, s * 0.7, fill);
      tower(g, s * 0.3, s * 0.35, s * 0.28, s * 0.7, fill);
      tower(g, 0, s * 0.35, s * 0.36, s * 0.92, fill);
      g.beginPath();
      g.moveTo(-s * 0.07, s * 0.35); g.lineTo(-s * 0.07, s * 0.18);
      g.arc(0, s * 0.18, s * 0.07, Math.PI, 0); g.lineTo(s * 0.07, s * 0.35);
      g.fillStyle = INK; g.fill();
    },
  },
  {
    id: "ruin", name: "Ruína",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-s * 0.42, s * 0.32); g.lineTo(-s * 0.42, -s * 0.2); g.lineTo(-s * 0.3, -s * 0.3);
      g.lineTo(-s * 0.22, -s * 0.12); g.lineTo(-s * 0.22, s * 0.32); g.closePath();
      g.fill(); g.stroke();
      g.beginPath();
      g.moveTo(s * 0.0, s * 0.32); g.lineTo(s * 0.0, -s * 0.38); g.lineTo(s * 0.12, -s * 0.28);
      g.lineTo(s * 0.2, -s * 0.42); g.lineTo(s * 0.2, s * 0.32); g.closePath();
      g.fill(); g.stroke();
      g.beginPath();
      g.moveTo(s * 0.32, s * 0.32); g.lineTo(s * 0.32, s * 0.05); g.lineTo(s * 0.44, -s * 0.02);
      g.lineTo(s * 0.44, s * 0.32); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-s * 0.5, s * 0.34); g.lineTo(s * 0.5, s * 0.34); g.stroke();
      g.fillStyle = INK;
      for (const [x, y] of [[-s * 0.12, s * 0.28], [s * 0.26, s * 0.3], [-s * 0.5, s * 0.28]]) {
        g.fillRect(x, y, s * 0.06, s * 0.05);
      }
    },
  },
  {
    id: "cylinder", name: "Igreja-cilindro",
    draw(g, s, fill) {
      const w = s * 0.36, top = -s * 0.32, bot = s * 0.36, ry = s * 0.1;
      g.fillStyle = fill;
      g.beginPath();
      g.moveTo(-w, top); g.lineTo(-w, bot);
      g.ellipse(0, bot, w, ry, 0, Math.PI, 0, true);
      g.lineTo(w, top);
      g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(0, top, w, ry, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // bands
      g.beginPath(); g.ellipse(0, s * 0.02, w, ry, 0, 0, Math.PI); g.stroke();
      // door
      g.beginPath(); g.moveTo(-s * 0.08, bot + ry * 0.9); g.lineTo(-s * 0.08, s * 0.2);
      g.arc(0, s * 0.2, s * 0.08, Math.PI, 0); g.lineTo(s * 0.08, bot + ry * 0.9);
      g.fillStyle = INK; g.fill();
      // antenna / spire
      g.beginPath(); g.moveTo(0, top); g.lineTo(0, -s * 0.62);
      g.moveTo(-s * 0.1, -s * 0.5); g.lineTo(s * 0.1, -s * 0.5); g.stroke();
    },
  },
  {
    id: "church", name: "Igreja / templo",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath(); g.rect(-s * 0.38, -s * 0.02, s * 0.5, s * 0.36); g.fill(); g.stroke();
      house(g, -s * 0.13, -s * 0.02, s * 0.5, s * 0.26, fill);
      tower(g, s * 0.26, s * 0.34, s * 0.22, s * 0.62, fill);
      g.beginPath(); g.moveTo(s * 0.26, -s * 0.28); g.lineTo(s * 0.26, -s * 0.52);
      g.moveTo(s * 0.17, -s * 0.43); g.lineTo(s * 0.35, -s * 0.43); g.stroke();
    },
  },
  {
    id: "tower", name: "Torre",
    draw(g, s, fill) {
      tower(g, 0, s * 0.4, s * 0.36, s * 0.95, fill);
      g.fillStyle = INK; g.fillRect(-s * 0.04, -s * 0.2, s * 0.08, s * 0.14);
    },
  },
  {
    id: "camp", name: "Acampamento",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath(); g.moveTo(-s * 0.42, s * 0.32); g.lineTo(0, -s * 0.36); g.lineTo(s * 0.42, s * 0.32);
      g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(0, -s * 0.36); g.lineTo(-s * 0.1, s * 0.32); g.lineTo(s * 0.1, s * 0.32); g.closePath();
      g.fillStyle = INK; g.fill();
      g.beginPath(); g.moveTo(0, -s * 0.36); g.lineTo(-s * 0.08, -s * 0.5); g.moveTo(0, -s * 0.36); g.lineTo(s * 0.08, -s * 0.5); g.stroke();
    },
  },
  {
    id: "cave", name: "Caverna / covil",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath(); g.moveTo(-s * 0.48, s * 0.32); g.quadraticCurveTo(-s * 0.3, -s * 0.5, s * 0.1, -s * 0.38);
      g.quadraticCurveTo(s * 0.5, -s * 0.2, s * 0.48, s * 0.32); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-s * 0.2, s * 0.32); g.quadraticCurveTo(-s * 0.18, -s * 0.12, s * 0.04, -s * 0.1);
      g.quadraticCurveTo(s * 0.22, -s * 0.06, s * 0.2, s * 0.32); g.closePath(); g.fillStyle = INK; g.fill();
    },
  },
  {
    id: "mine", name: "Mina",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath(); g.moveTo(-s * 0.4, s * 0.34); g.lineTo(-s * 0.4, -s * 0.1); g.lineTo(0, -s * 0.36);
      g.lineTo(s * 0.4, -s * 0.1); g.lineTo(s * 0.4, s * 0.34); g.closePath(); g.fill(); g.stroke();
      g.save(); g.lineWidth *= 1.6;
      g.beginPath(); g.moveTo(-s * 0.2, s * 0.24); g.lineTo(s * 0.18, -s * 0.12);
      g.moveTo(s * 0.2, s * 0.24); g.lineTo(-s * 0.18, -s * 0.12); g.stroke(); g.restore();
    },
  },
  {
    id: "bunker", name: "Ruína do mundo antigo",
    draw(g, s, fill) {
      // a broken tower block: the old world sticking out of the new one
      g.fillStyle = fill;
      g.beginPath(); g.moveTo(-s * 0.3, s * 0.36); g.lineTo(-s * 0.3, -s * 0.42); g.lineTo(-s * 0.05, -s * 0.42);
      g.lineTo(s * 0.02, -s * 0.25); g.lineTo(s * 0.12, -s * 0.32); g.lineTo(s * 0.12, s * 0.36); g.closePath();
      g.fill(); g.stroke();
      g.beginPath(); g.rect(s * 0.12, -s * 0.05, s * 0.26, s * 0.41); g.fill(); g.stroke();
      g.fillStyle = INK;
      for (let yy = -0.3; yy < 0.3; yy += 0.16) for (const xx of [-0.22, -0.08]) g.fillRect(s * xx, s * yy, s * 0.07, s * 0.07);
      g.fillRect(s * 0.2, s * 0.04, s * 0.1, s * 0.06);
    },
  },
  {
    id: "flag", name: "Base de facção",
    draw(g, s, fill) {
      g.save(); g.lineWidth *= 1.3;
      g.beginPath(); g.moveTo(-s * 0.25, s * 0.42); g.lineTo(-s * 0.25, -s * 0.48); g.stroke(); g.restore();
      g.beginPath(); g.moveTo(-s * 0.25, -s * 0.46); g.lineTo(s * 0.4, -s * 0.3); g.lineTo(-s * 0.25, -s * 0.1);
      g.closePath(); g.fillStyle = fill; g.fill(); g.stroke();
      g.beginPath(); g.ellipse(-s * 0.25, s * 0.42, s * 0.18, s * 0.06, 0, 0, Math.PI * 2); g.fillStyle = INK; g.fill();
    },
  },
  {
    id: "poi", name: "Ponto de interesse",
    draw(g, s, fill) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = i % 2 ? s * 0.18 : s * 0.42;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath(); g.fillStyle = fill; g.fill(); g.stroke();
    },
  },
  {
    id: "skull", name: "Perigo",
    draw(g, s, fill) {
      g.fillStyle = fill;
      g.beginPath(); g.arc(0, -s * 0.08, s * 0.32, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(s * 0.18, s * 0.34);
      g.lineTo(-s * 0.18, s * 0.34); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = INK;
      g.beginPath(); g.arc(-s * 0.12, -s * 0.06, s * 0.08, 0, Math.PI * 2); g.arc(s * 0.12, -s * 0.06, s * 0.08, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(0, s * 0.04); g.lineTo(-s * 0.04, s * 0.13); g.lineTo(s * 0.04, s * 0.13); g.fill();
    },
  },
];

export const ICON_BY_ID: Record<string, IconDef> = Object.fromEntries(ICONS.map((i) => [i.id, i]));

export function drawIcon(g: CanvasRenderingContext2D, id: string, x: number, y: number, s: number, fill = "#f4efe3") {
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
