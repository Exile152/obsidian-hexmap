// The map editor UI. Plain DOM + canvas, no Obsidian imports, so it also runs in the test harness.

import {
  HexMap, HexFeature, HEX, cleanFeature, floodFill, hexCenter, hexId, hexesInRadius,
  makeChildMap, mapSize, parseHexId, pixelToHex, resizeMap,
} from "./model";
import { render, renderFull } from "./render";
import { ICONS, INK, TERRAIN_SYMBOLS, drawIcon, drawSymbol } from "./icons";

export interface EditorHost {
  onChange(map: HexMap): void;
  openLink(link: string, newTab: boolean): void;
  linkExists(link: string): boolean;
  attachLinkSuggest?(input: HTMLInputElement, onPick: (value: string) => void): void;
  exportPng(blob: Blob, map: HexMap): Promise<void> | void;
  notice(msg: string): void;
}

type Tool = "pan" | "paint" | "fill" | "icon" | "select" | "erase";

const TOOLS: { id: Tool; label: string; key: string; tip: string }[] = [
  { id: "select", label: "Selecionar", key: "s", tip: "Clique num hex para editar nome, ícone e nota (S). Duplo clique abre a nota." },
  { id: "paint", label: "Pincel", key: "b", tip: "Pinta terreno arrastando (B). Tamanho 1–3." },
  { id: "fill", label: "Balde", key: "f", tip: "Preenche a área contígua do mesmo terreno (F)." },
  { id: "icon", label: "Ícone", key: "i", tip: "Carimba o ícone escolhido (I). Clique de novo no mesmo hex remove." },
  { id: "erase", label: "Apagar", key: "e", tip: "Remove ícone e nome do hex (E). O link e as notas ficam." },
  { id: "pan", label: "Mover", key: "h", tip: "Arrasta o mapa (H). Também: botão do meio, botão direito ou espaço+arrastar." },
];

const GLYPHS: string[] = ["none", ...TERRAIN_SYMBOLS];

interface Snapshot { terrain: string[][]; features: Record<string, HexFeature>; cols: number; rows: number }

export class MapEditor {
  /** the map currently shown (the root map or a sub-map) */
  map: HexMap;
  /** the whole file */
  rootMap: HexMap;
  /** hex numbers leading from the root map to the current sub-map */
  trail: string[] = [];
  root: HTMLElement;
  private crumbs!: HTMLElement;
  host: EditorHost;
  readOnly: boolean;

  private canvas!: HTMLCanvasElement;
  private wrap!: HTMLElement;
  private status!: HTMLElement;
  private inspector!: HTMLElement;
  private toolButtons = new Map<Tool, HTMLElement>();
  private terrainList!: HTMLElement;
  private iconList!: HTMLElement;
  private undoBtn!: HTMLButtonElement;
  private redoBtn!: HTMLButtonElement;

  tool: Tool = "paint";
  brush = 0;
  terrainId: string;
  iconId = "village";
  iconColor = "";
  zoom = 1;
  panX = 0;
  panY = 0;
  selected: [number, number] | null = null;
  hover: [number, number] | null = null;

  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  private pointers = new Map<number, { x: number; y: number }>();
  private drag: null | { kind: "pan"; sx: number; sy: number; px: number; py: number; moved: boolean }
    | { kind: "paint"; last: string } | { kind: "pinch"; d: number; cx: number; cy: number; zoom: number; px: number; py: number } = null;
  private spaceDown = false;
  private raf = 0;
  private ro?: ResizeObserver;
  private fitted = false;
  private cleanup: (() => void)[] = [];

  constructor(root: HTMLElement, map: HexMap, host: EditorHost, opts: { readOnly?: boolean } = {}) {
    this.root = root;
    this.map = map;
    this.rootMap = map;
    this.host = host;
    this.readOnly = !!opts.readOnly;
    this.terrainId = map.terrains[2]?.id ?? map.terrains[0].id;
    if (this.readOnly) this.tool = "pan";
    this.build();
  }

  // ---------------------------------------------------------------- public

  setMap(map: HexMap, keepView = true) {
    this.rootMap = map;
    let cur = map;
    const trail: string[] = [];
    for (const k of this.trail) { const c = cur.children?.[k]; if (!c) break; cur = c; trail.push(k); }
    if (trail.length !== this.trail.length) keepView = false;
    this.trail = trail;
    this.map = cur;
    if (!map.terrains.some((t) => t.id === this.terrainId)) this.terrainId = map.terrains[0].id;
    if (this.selected && (this.selected[0] >= map.cols || this.selected[1] >= map.rows)) this.selected = null;
    if (!keepView) this.fitted = false;
    this.refreshPalettes();
    this.refreshInspector();
    this.refreshCrumbs();
    this.requestDraw();
  }

  /** Go into the sub-map of hex `id` on the current map. */
  enter(id: string) {
    const c = this.map.children?.[id];
    if (!c) return false;
    this.trail.push(id);
    this.switchTo(c);
    return true;
  }

  /** Go up to trail level `depth` (0 = root map). */
  up(depth = this.trail.length - 1) {
    if (depth < 0 || depth >= this.trail.length) return;
    const leaving = this.trail[depth];
    this.trail = this.trail.slice(0, depth);
    let cur = this.rootMap;
    for (const k of this.trail) cur = cur.children![k];
    this.switchTo(cur);
    const p = parseHexId(leaving, cur);
    if (p) { this.selected = p; this.refreshInspector(); }
  }

  /** Open a path like "1612/0304" (used by embeds). */
  goTo(path: string[]) {
    this.trail = [];
    this.switchTo(this.rootMap);
    for (const k of path) if (!this.enter(k)) break;
  }

  private switchTo(m: HexMap) {
    this.map = m;
    this.undoStack = [];
    this.redoStack = [];
    this.selected = null;
    this.hover = null;
    if (!m.terrains.some((t) => t.id === this.terrainId)) this.terrainId = m.terrains[0].id;
    this.fitted = false;
    this.fit();
    this.refreshPalettes();
    this.refreshInspector();
    this.refreshCrumbs();
    this.refreshToolbar();
    this.requestDraw();
  }

  private refreshCrumbs() {
    const el = this.crumbs;
    if (!el) return;
    el.innerHTML = "";
    if (!this.trail.length) { el.style.display = "none"; return; }
    el.style.display = "";
    const names = [this.rootMap.name, ...this.trail];
    names.forEach((n, i) => {
      if (i) this.el("span", "hexmap-crumb-sep", el, "›");
      const last = i === names.length - 1;
      const b = this.el(last ? "span" : "button", last ? "hexmap-crumb-cur" : "hexmap-btn hexmap-small", el, i ? `hex ${n}` : n);
      if (!last) (b as HTMLButtonElement).onclick = () => this.up(i);
    });
    this.el("span", "hexmap-muted", el, `  1 hex = ${this.map.hexKm} km`);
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

  private el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, parent?: HTMLElement, text?: string): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  private build() {
    const root = this.root;
    root.innerHTML = "";
    root.classList.add("hexmap-root");
    if (this.readOnly) root.classList.add("hexmap-readonly");
    root.tabIndex = 0;

    if (!this.readOnly) {
      // ---------- top bar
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
        b.onclick = () => { this.brush = n; this.refreshToolbar(); };
      }
      const hist = this.el("div", "hexmap-group", bar);
      this.undoBtn = this.el("button", "hexmap-btn", hist, "↶");
      this.undoBtn.title = "Desfazer (Ctrl+Z)";
      this.undoBtn.onclick = () => this.undo();
      this.redoBtn = this.el("button", "hexmap-btn", hist, "↷");
      this.redoBtn.title = "Refazer (Ctrl+Y)";
      this.redoBtn.onclick = () => this.redo();

      const viewG = this.el("div", "hexmap-group", bar);
      this.toggle(viewG, "Grade", "showGrid");
      this.toggle(viewG, "Números", "showNumbers");
      this.toggle(viewG, "Nomes", "showLabels");

      const right = this.el("div", "hexmap-group hexmap-right", bar);
      const fitB = this.el("button", "hexmap-btn", right, "Enquadrar");
      fitB.title = "Mostrar o mapa inteiro (0)";
      fitB.onclick = () => this.fit();
      const png = this.el("button", "hexmap-btn", right, "Exportar PNG");
      png.title = "Salva um PNG do mapa ao lado do arquivo (sobrescreve o anterior, então mapas do Leaflet continuam funcionando)";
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
      this.el("div", "hexmap-heading", side, "Ícones");
      this.iconList = this.el("div", "hexmap-icons", side);
      const colorRow = this.el("label", "hexmap-colorrow", side);
      this.el("span", "", colorRow, "Cor do ícone");
      const ci = this.el("input", "", colorRow) as HTMLInputElement;
      ci.type = "color";
      ci.value = INK;
      ci.oninput = () => { this.iconColor = ci.value.toLowerCase() === INK ? "" : ci.value; this.refreshPalettes(); };
      const reset = this.el("button", "hexmap-btn hexmap-small", colorRow, "padrão");
      reset.onclick = () => { ci.value = INK; this.iconColor = ""; this.refreshPalettes(); };
      const cr = this.el("div", "hexmap-credit", side);
      cr.innerHTML = 'Símbolos: <a href="https://game-icons.net">game-icons.net</a> (Lorc, Delapouite e outros), CC BY 3.0';
    }

    this.wrap = this.el("div", "hexmap-canvas-wrap", body);
    this.canvas = this.el("canvas", "hexmap-canvas", this.wrap);
    this.crumbs = this.el("div", "hexmap-crumbs", this.wrap);
    this.crumbs.style.display = "none";
    if (!this.readOnly) this.inspector = this.el("div", "hexmap-inspector", body);
    this.status = this.el("div", "hexmap-status", root);

    this.refreshPalettes();
    this.refreshToolbar();
    this.refreshInspector();
    this.bindEvents();

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.wrap);
  }

  private toggle(parent: HTMLElement, label: string, key: "showGrid" | "showNumbers" | "showLabels") {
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
    (b as any)._sync = sync;
  }

  private refreshToolbar() {
    for (const [id, b] of this.toolButtons) b.classList.toggle("is-active", id === this.tool);
    this.root.querySelectorAll<HTMLElement>(".hexmap-size").forEach((b) => b.classList.toggle("is-active", Number(b.dataset.size) === this.brush));
    if (this.undoBtn) this.undoBtn.disabled = !this.undoStack.length;
    if (this.redoBtn) this.redoBtn.disabled = !this.redoStack.length;
    this.wrap && (this.wrap.dataset.tool = this.tool);
  }

  private refreshPalettes() {
    if (this.readOnly || !this.terrainList) return;
    this.terrainList.innerHTML = "";
    for (const t of this.map.terrains) {
      const row = this.el("button", "hexmap-terrain", this.terrainList);
      row.classList.toggle("is-active", t.id === this.terrainId);
      const sw = this.el("canvas", "hexmap-swatch", row) as HTMLCanvasElement;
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
      const cv = this.el("canvas", "", b) as HTMLCanvasElement;
      const dpr = window.devicePixelRatio || 1;
      cv.width = 34 * dpr; cv.height = 34 * dpr;
      cv.style.width = "34px"; cv.style.height = "34px";
      const g = cv.getContext("2d")!;
      g.scale(dpr, dpr);
      drawIcon(g, ic.id, 17, 17, 30, this.iconColor || undefined);
      b.onclick = () => { this.iconId = ic.id; this.setTool("icon"); this.refreshPalettes(); };
    }
  }

  private paintSwatch(cv: HTMLCanvasElement, terrainId: string) {
    const dpr = window.devicePixelRatio || 1;
    cv.width = 30 * dpr; cv.height = 26 * dpr;
    cv.style.width = "30px"; cv.style.height = "26px";
    const g = cv.getContext("2d")!;
    // render a 1x1 map with that terrain
    const mini: HexMap = { ...this.map, cols: 1, rows: 1, terrain: [[terrainId]], features: {}, view: { showGrid: true, showNumbers: false, showLabels: false } };
    const z = (26 / (Math.sqrt(3) * HEX)) * 0.98;
    render(g, mini, { zoom: z, panX: 15 - HEX * z, panY: 13 - (Math.sqrt(3) / 2) * HEX * z, dpr, width: 30, height: 26, background: "rgba(0,0,0,0)" });
  }

  private setTool(t: Tool) {
    this.tool = t;
    this.refreshToolbar();
    this.requestDraw();
  }

  // ---------------------------------------------------------------- inspector

  private refreshInspector() {
    if (this.readOnly || !this.inspector) return;
    const ins = this.inspector;
    ins.innerHTML = "";
    if (!this.selected) {
      this.el("div", "hexmap-heading", ins, "Hex");
      this.el("p", "hexmap-muted", ins, "Use Selecionar (S) e clique num hex para dar nome, ícone, link para nota e anotações do mestre.");
      this.el("p", "hexmap-muted", ins, `Escala: 1 hex = ${this.map.hexKm} km. Passe o mouse para ver a distância até o hex selecionado.`);
      return;
    }
    const [c, r] = this.selected;
    const id = hexId(c, r, this.map);
    const f = this.map.features[id] ?? {};
    this.el("div", "hexmap-heading", ins, `Hex ${id}`);

    const field = (label: string) => { const l = this.el("label", "hexmap-field", ins); this.el("span", "", l, label); return l; };

    const terr = this.el("select", "", field("Terreno")) as HTMLSelectElement;
    for (const t of this.map.terrains) {
      const o = this.el("option", "", terr, t.name) as HTMLOptionElement;
      o.value = t.id;
    }
    terr.value = this.map.terrain[r][c];
    terr.onchange = () => { this.snapshot(); this.map.terrain[r][c] = terr.value; this.changed(); };

    const icon = this.el("select", "", field("Ícone")) as HTMLSelectElement;
    const none = this.el("option", "", icon, "— nenhum —") as HTMLOptionElement;
    none.value = "";
    for (const ic of ICONS) { const o = this.el("option", "", icon, ic.name) as HTMLOptionElement; o.value = ic.id; }
    icon.value = f.icon ?? "";
    icon.onchange = () => this.setFeature(id, { icon: icon.value });

    const colorL = field("Cor do ícone");
    const col = this.el("input", "", colorL) as HTMLInputElement;
    col.type = "color";
    col.value = f.color || INK;
    col.onchange = () => this.setFeature(id, { color: col.value.toLowerCase() === INK ? "" : col.value });

    const label = this.el("input", "", field("Nome no mapa")) as HTMLInputElement;
    label.value = f.label ?? "";
    label.placeholder = "ex.: Darsburg";

    const linkL = field("Nota ligada");
    const linkRow = this.el("div", "hexmap-linkrow", linkL);
    const link = this.el("input", "", linkRow) as HTMLInputElement;
    link.value = f.link ?? "";
    link.placeholder = "nome da nota";
    const open = this.el("button", "hexmap-btn", linkRow, "Abrir");
    open.onclick = () => { const l = this.map.features[id]?.link; if (l) this.host.openLink(l, false); syncLink(); };
    const use = this.el("button", "hexmap-btn hexmap-small", linkL, "");
    use.onclick = () => { const lb = this.map.features[id]?.label; if (lb) { link.value = lb; this.setFeature(id, { link: lb }); syncLink(); } };
    const syncLink = () => {
      const cur = this.map.features[id] ?? {};
      open.disabled = !cur.link;
      open.textContent = cur.link && !this.host.linkExists(cur.link) ? "Criar" : "Abrir";
      open.title = cur.link && !this.host.linkExists(cur.link) ? "A nota ainda não existe: cria e abre" : "Abrir a nota";
      use.textContent = `Ligar a “${cur.label ?? ""}”`;
      use.style.display = !cur.link && cur.label ? "" : "none";
    };
    this.liveText(label, id, "label", syncLink);
    this.liveText(link, id, "link", syncLink);
    this.host.attachLinkSuggest?.(link, (v) => { link.value = v; this.setFeature(id, { link: v }); syncLink(); });
    syncLink();

    const notes = this.el("textarea", "", field("Notas do mestre")) as HTMLTextAreaElement;
    notes.rows = 5;
    notes.value = f.notes ?? "";
    this.liveText(notes, id, "notes");

    // ---- sub-map
    this.el("div", "hexmap-heading hexmap-gap", ins, "Submapa");
    const child = this.map.children?.[id];
    if (child) {
      this.el("p", "hexmap-muted", ins, `${child.cols}×${child.rows} hexes de ${child.hexKm} km (${child.ratio ?? "?"} por hex daqui).`);
      const row = this.el("div", "hexmap-linkrow", ins);
      const go = this.el("button", "hexmap-btn mod-cta", row, "Entrar");
      go.title = "Também: duplo clique no hex";
      go.onclick = () => this.enter(id);
      const del = this.el("button", "hexmap-btn hexmap-danger", row, "Apagar submapa");
      del.onclick = () => {
        if (del.dataset.armed) { delete this.map.children![id]; if (!Object.keys(this.map.children!).length) delete this.map.children; this.changed(); this.refreshInspector(); return; }
        del.dataset.armed = "1";
        del.textContent = "Certeza? Clique de novo";
      };
    } else {
      this.el("p", "hexmap-muted", ins, "Abre um mapa mais detalhado dentro deste hex, guardado neste mesmo arquivo. Começa pintado com o terreno daqui e dos vizinhos.");
      const row = this.el("div", "hexmap-linkrow", ins);
      const n = this.el("input", "", row) as HTMLInputElement;
      n.type = "number"; n.min = "2"; n.max = "40"; n.value = "5";
      n.title = "Quantos hexes menores cabem de lado a lado neste hex";
      n.style.width = "4em";
      const kmL = this.el("span", "hexmap-muted", row);
      const upd = () => { kmL.textContent = `hexes de ${+(this.map.hexKm / (Number(n.value) || 5)).toFixed(2)} km`; };
      n.oninput = upd; upd();
      n.onkeydown = (e) => e.stopPropagation();
      const mk = this.el("button", "hexmap-btn", ins, "Criar submapa");
      mk.onclick = () => {
        this.map.children = this.map.children ?? {};
        this.map.children[id] = makeChildMap(this.map, c, r, Number(n.value) || 5);
        this.changed();
        this.enter(id);
      };
    }

    const clear = this.el("button", "hexmap-btn hexmap-danger", ins, "Limpar hex");
    clear.onclick = () => {
      this.snapshot();
      delete this.map.features[id];
      this.changed();
      this.refreshInspector();
    };
  }

  /** text fields: one undo step per focus, save as you type */
  private liveText(input: HTMLInputElement | HTMLTextAreaElement, id: string, key: "label" | "link" | "notes", after?: () => void) {
    let snapped = false;
    input.onfocus = () => { snapped = false; };
    input.oninput = () => {
      if (!snapped) { this.snapshot(); snapped = true; }
      this.setFeature(id, { [key]: input.value }, false);
      after?.();
    };
    input.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter" && input.tagName === "INPUT") input.blur(); };
  }

  private setFeature(id: string, patch: Partial<HexFeature>, snap = true) {
    if (snap) this.snapshot();
    const merged = cleanFeature({ ...(this.map.features[id] ?? {}), ...patch } as HexFeature);
    if (merged) this.map.features[id] = merged;
    else delete this.map.features[id];
    this.changed();
  }

  // ---------------------------------------------------------------- settings modal

  private openSettings() {
    const overlay = this.el("div", "hexmap-modal-bg", this.root);
    const m = this.el("div", "hexmap-modal", overlay);
    this.el("h3", "", m, "Configurar mapa");
    const field = (label: string, parent = m) => { const l = this.el("label", "hexmap-field", parent); this.el("span", "", l, label); return l; };
    const name = this.el("input", "", field("Nome")) as HTMLInputElement;
    name.value = this.map.name;
    const grid = this.el("div", "hexmap-grid3", m);
    const cols = this.el("input", "", field("Colunas", grid)) as HTMLInputElement;
    cols.type = "number"; cols.min = "1"; cols.max = "400"; cols.value = String(this.map.cols);
    const rows = this.el("input", "", field("Linhas", grid)) as HTMLInputElement;
    rows.type = "number"; rows.min = "1"; rows.max = "400"; rows.value = String(this.map.rows);
    const km = this.el("input", "", field("km por hex", grid)) as HTMLInputElement;
    km.type = "number"; km.min = "0.1"; km.step = "any"; km.value = String(this.map.hexKm);
    this.el("p", "hexmap-muted", m, "Diminuir colunas/linhas corta o que estiver fora. Aumentar preenche com o primeiro terreno da lista.");

    this.el("div", "hexmap-heading", m, "Terrenos");
    const list = this.el("div", "hexmap-terrain-edit", m);
    const terrains = this.map.terrains.map((t) => ({ ...t }));
    const drawList = () => {
      list.innerHTML = "";
      terrains.forEach((t, i) => {
        const row = this.el("div", "hexmap-terrain-row", list);
        const nm = this.el("input", "", row) as HTMLInputElement;
        nm.value = t.name;
        nm.oninput = () => { t.name = nm.value; };
        const co = this.el("input", "", row) as HTMLInputElement;
        co.type = "color"; co.value = t.color;
        co.oninput = () => { t.color = co.value; };
        const gl = this.el("select", "", row) as HTMLSelectElement;
        for (const k of GLYPHS) { const o = this.el("option", "", gl, k === "none" ? "— sem símbolo —" : k) as HTMLOptionElement; o.value = k; }
        if (!GLYPHS.includes(t.glyph)) { const o = this.el("option", "", gl, t.glyph) as HTMLOptionElement; o.value = t.glyph; }
        gl.value = t.glyph;
        gl.onchange = () => { t.glyph = gl.value; };
        const up = this.el("button", "hexmap-btn hexmap-small", row, "↑");
        up.title = "Subir (o primeiro da lista é o terreno de preenchimento)";
        up.disabled = i === 0;
        up.onclick = () => { [terrains[i - 1], terrains[i]] = [terrains[i], terrains[i - 1]]; drawList(); };
        const del = this.el("button", "hexmap-btn hexmap-small", row, "✕");
        const used = this.map.terrain.some((rw) => rw.includes(t.id));
        del.disabled = terrains.length <= 1;
        del.title = used ? "Em uso: os hexes desse terreno viram o primeiro da lista" : "Remover";
        del.onclick = () => { terrains.splice(i, 1); drawList(); };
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
    const close = () => { overlay.remove(); this.root.focus({ preventScroll: true }); };
    cancel.onclick = close;
    overlay.onclick = (e) => { if (e.target === overlay) close(); };
    m.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Escape") close(); };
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
      if (nc !== this.map.cols || nr !== this.map.rows) { resizeMap(this.map, nc, nr); this.selected = null; }
      if (!ids.has(this.terrainId)) this.terrainId = fill;
      close();
      this.changed();
      this.refreshPalettes();
      this.refreshInspector();
    };
    name.focus();
  }

  // ---------------------------------------------------------------- undo

  private snapshot() {
    this.undoStack.push(this.capture());
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack = [];
    this.refreshToolbar();
  }
  private capture(): Snapshot {
    return {
      terrain: this.map.terrain.map((r) => r.slice()),
      features: JSON.parse(JSON.stringify(this.map.features)),
      cols: this.map.cols, rows: this.map.rows,
    };
  }
  private restore(s: Snapshot) {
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

  private changed() {
    this.requestDraw();
    if (!this.readOnly) this.host.onChange(this.rootMap);
  }

  // ---------------------------------------------------------------- export

  private async exportPng() {
    const cv = renderFull(this.map, 2, (l) => this.host.linkExists(l));
    const blob: Blob | null = await new Promise((res) => cv.toBlob(res, "image/png"));
    if (!blob) { this.host.notice("Não consegui gerar o PNG."); return; }
    await this.host.exportPng(blob, this.map);
  }

  // ---------------------------------------------------------------- input

  private toWorld(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [(clientX - r.left - this.panX) / this.zoom, (clientY - r.top - this.panY) / this.zoom];
  }
  private hexAt(clientX: number, clientY: number) {
    const [x, y] = this.toWorld(clientX, clientY);
    return pixelToHex(x, y, this.map);
  }

  private bindEvents() {
    const cv = this.canvas;
    const on = <K extends keyof HTMLElementEventMap>(t: EventTarget, ev: K | string, fn: (e: any) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(ev, fn, o);
      this.cleanup.push(() => t.removeEventListener(ev, fn, o));
    };

    on(cv, "contextmenu", (e: MouseEvent) => e.preventDefault());

    on(cv, "pointerdown", (e: PointerEvent) => {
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

    on(cv, "pointermove", (e: PointerEvent) => {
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
      const changedHover = (h?.[0] !== this.hover?.[0]) || (h?.[1] !== this.hover?.[1]);
      this.hover = h;
      if (d?.kind === "paint" && h) {
        const k = `${h[0]},${h[1]}`;
        if (k !== d.last) { d.last = k; this.applyTool(h, false); }
      }
      if (changedHover) { this.updateStatus(); this.requestDraw(); }
    });

    const end = (e: PointerEvent) => {
      const d = this.drag;
      this.pointers.delete(e.pointerId);
      if (d?.kind === "pan" && !d.moved && this.readOnly && e.button === 0) {
        const h = this.hexAt(e.clientX, e.clientY);
        if (h && !this.enter(hexId(h[0], h[1], this.map))) this.openLinkAt(h, e.ctrlKey || e.metaKey);
      }
      if (d?.kind === "pinch" && this.pointers.size === 1) { this.drag = null; return; }
      if (this.pointers.size === 0) this.drag = null;
    };
    on(cv, "pointerup", end);
    on(cv, "pointercancel", end);
    on(cv, "pointerleave", () => { if (!this.drag) { this.hover = null; this.updateStatus(); this.requestDraw(); } });

    on(cv, "dblclick", (e: MouseEvent) => {
      const h = this.hexAt(e.clientX, e.clientY);
      if (!h || this.readOnly || !(this.tool === "select" || this.tool === "pan")) return;
      const id = hexId(h[0], h[1], this.map);
      if (!(e.ctrlKey || e.metaKey) && this.enter(id)) return;
      this.openLinkAt(h, e.ctrlKey || e.metaKey);
    });

    on(cv, "wheel", (e: WheelEvent) => {
      e.preventDefault();
      const rect = cv.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
      const z = clampZoom(this.zoom * factor);
      this.panX = mx - ((mx - this.panX) / this.zoom) * z;
      this.panY = my - ((my - this.panY) / this.zoom) * z;
      this.zoom = z;
      this.requestDraw();
    }, { passive: false });

    on(this.root, "keydown", (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement;
      if (tgt && (tgt.tagName === "INPUT" || tgt.tagName === "TEXTAREA" || tgt.tagName === "SELECT")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); this.undo(); return; }
      if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) { e.preventDefault(); this.redo(); return; }
      if (mod || e.altKey) return;
      if (e.key === " ") { this.spaceDown = true; e.preventDefault(); return; }
      if (e.key === "0") { this.fit(); return; }
      if (e.key === "Backspace" && this.trail.length) { e.preventDefault(); this.up(); return; }
      if (this.readOnly) return;
      const t = TOOLS.find((t) => t.key === e.key.toLowerCase());
      if (t) { this.setTool(t.id); e.preventDefault(); return; }
      if (["1", "2", "3"].includes(e.key)) { this.brush = Number(e.key) - 1; this.refreshToolbar(); this.requestDraw(); }
      if (e.key === "Escape") { this.selected = null; this.refreshInspector(); this.requestDraw(); }
    });
    on(this.root, "keyup", (e: KeyboardEvent) => { if (e.key === " ") this.spaceDown = false; });
    // keep keyboard shortcuts working after clicking buttons that get rebuilt
    const refocus = () => {
      const a = document.activeElement as HTMLElement | null;
      if (a && this.root.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
      if (this.root.querySelector(".hexmap-modal")) return;
      this.root.focus({ preventScroll: true });
    };
    on(this.root, "click", refocus);
    on(cv, "pointerdown", () => {
      const a = document.activeElement as HTMLElement | null;
      if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) a.blur();
      refocus();
    });
  }

  private openLinkAt(h: [number, number], newTab: boolean): boolean {
    const f = this.map.features[hexId(h[0], h[1], this.map)];
    if (!f?.link) return false;
    this.host.openLink(f.link, newTab);
    return true;
  }

  private applyTool(h: [number, number], first: boolean) {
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
          this.undoStack.push(before); this.redoStack = []; this.refreshToolbar();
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

  private updateStatus() {
    const parts: string[] = [];
    const m = this.map;
    parts.push(`${m.name} · ${m.cols}×${m.rows} · 1 hex = ${m.hexKm} km`);
    if (this.hover) {
      const [c, r] = this.hover;
      const id = hexId(c, r, m);
      const t = m.terrains.find((t) => t.id === m.terrain[r][c]);
      const f = m.features[id];
      let s = `${id} ${t?.name ?? ""}`;
      if (f?.label) s += ` · ${f.label}`;
      if (f?.link) s += ` · → ${f.link}`;
      parts.push(s);
      if (this.selected && (this.selected[0] !== c || this.selected[1] !== r)) {
        const d = hexDistance(this.selected, this.hover);
        parts.push(`distância de ${hexId(...this.selected, m)}: ${d} hex ≈ ${+(d * m.hexKm).toFixed(1)} km`);
      }
    }
    this.status.textContent = parts.join("   |   ");
  }

  // ---------------------------------------------------------------- draw

  private resize() {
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

  private draw() {
    const r = this.wrap.getBoundingClientRect();
    if (!r.width) return;
    const g = this.canvas.getContext("2d")!;
    const showBrush = !this.readOnly && this.hover && this.tool === "paint" && !this.drag;
    render(g, this.map, {
      zoom: this.zoom, panX: this.panX, panY: this.panY, dpr: window.devicePixelRatio || 1,
      width: r.width, height: r.height,
      selected: this.readOnly ? null : this.selected,
      hover: this.hover,
      brush: showBrush ? hexesInRadius(this.hover![0], this.hover![1], this.brush, this.map) : null,
      linkExists: (l) => this.host.linkExists(l),
    });
    this.updateStatus();
    const f = this.hover && this.map.features[hexId(this.hover[0], this.hover[1], this.map)];
    this.canvas.style.cursor = this.readOnly && f?.link ? "pointer" : "";
  }
}

function clampZoom(z: number) { return Math.max(0.05, Math.min(6, z)); }

function hexDistance(a: [number, number], b: [number, number]) {
  const toCube = ([c, r]: [number, number]) => { const q = c, rr = r - (c - (c & 1)) / 2; return [q, rr, -q - rr]; };
  const A = toCube(a), B = toCube(b);
  return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2]));
}

export { hexCenter };
