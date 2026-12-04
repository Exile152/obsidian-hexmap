import {
  AbstractInputSuggest, App, MarkdownRenderChild, Modal, Notice, Plugin, Setting, TAbstractFile, TFile,
  TFolder, TextFileView, WorkspaceLeaf, normalizePath,
} from "obsidian";
import { HexMap, allMaps, newMap, parseMap, serializeMap } from "./model";
import { MapEditor, EditorHost } from "./editor";

const VIEW_TYPE = "hexmap-view";
const EXT = "hexmap";

export default class HexmapPlugin extends Plugin {
  async onload() {
    this.registerView(VIEW_TYPE, (leaf) => new HexmapView(leaf, this));
    this.registerExtensions([EXT], VIEW_TYPE);

    this.addRibbonIcon("hexagon", "Novo mapa hex", () => this.newMapDialog());
    this.addCommand({ id: "new-map", name: "Criar novo mapa hex", callback: () => this.newMapDialog() });

    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (file instanceof TFolder) {
        menu.addItem((i) => i.setTitle("Novo mapa hex").setIcon("hexagon").onClick(() => this.newMapDialog(file)));
      }
    }));

    // ```hexmap
    // Mapas/Oregon.hexmap
    // height: 500
    // ```
    this.registerMarkdownCodeBlockProcessor("hexmap", (src, el, ctx) => {
      const lines = src.split("\n").map((l) => l.trim()).filter(Boolean);
      let target = "";
      let height = 420;
      let sub: string[] = [];
      for (const l of lines) {
        const m = /^height\s*:\s*(\d+)/i.exec(l);
        const sm = /^sub(?:mapa)?\s*:\s*(.+)$/i.exec(l);
        if (m) height = Number(m[1]);
        else if (sm) sub = sm[1].split(/[\/>, ]+/).filter(Boolean);
        else if (!target) target = l.replace(/^\[\[|\]\]$/g, "").replace(/^!/, "");
      }
      const child = new HexmapEmbed(el, this, target, ctx.sourcePath, height, sub);
      ctx.addChild(child);
    });

    // keep hex -> note links alive when notes get renamed or moved
    this.registerEvent(this.app.vault.on("rename", (file, oldPath) => this.onRename(file, oldPath)));
  }

  async newMapDialog(folder?: TFolder) {
    new NewMapModal(this.app, async (name, cols, rows, km) => {
      const parent = folder ?? this.app.fileManager.getNewFileParent(this.app.workspace.getActiveFile()?.path ?? "");
      let path = normalizePath(`${parent.path === "/" ? "" : parent.path + "/"}${name}.${EXT}`);
      let n = 1;
      while (this.app.vault.getAbstractFileByPath(path)) {
        path = normalizePath(`${parent.path === "/" ? "" : parent.path + "/"}${name} ${++n}.${EXT}`);
      }
      const file = await this.app.vault.create(path, serializeMap(newMap(name, cols, rows, km)));
      await this.app.workspace.getLeaf(true).openFile(file);
    }).open();
  }

  makeHost(getFile: () => TFile | null, onChange: (m: HexMap) => void): EditorHost {
    const app = this.app;
    return {
      onChange,
      linkExists: (link) => !!app.metadataCache.getFirstLinkpathDest(stripLink(link), getFile()?.path ?? ""),
      openLink: (link, newTab) => { app.workspace.openLinkText(stripLink(link), getFile()?.path ?? "", newTab); },
      attachLinkSuggest: (input, onPick) => { new NoteSuggest(app, input, () => getFile()?.path ?? "", onPick); },
      notice: (msg) => new Notice(msg),
      exportPng: async (blob) => {
        const file = getFile();
        if (!file) return;
        const path = file.path.replace(/\.[^.]+$/, ".png");
        const data = await blob.arrayBuffer();
        const existing = app.vault.getAbstractFileByPath(path);
        if (existing instanceof TFile) await app.vault.modifyBinary(existing, data);
        else await app.vault.createBinary(path, data);
        new Notice(`PNG salvo em ${path}`);
      },
    };
  }

  private async onRename(file: TAbstractFile, oldPath: string) {
    if (!(file instanceof TFile) || file.extension === EXT) return;
    const oldBase = oldPath.split("/").pop()!.replace(/\.md$/, "");
    const oldNoExt = oldPath.replace(/\.md$/, "");
    const maps = this.app.vault.getFiles().filter((f) => f.extension === EXT);
    for (const mf of maps) {
      let changed = false;
      await this.app.vault.process(mf, (text) => {
        let map: HexMap;
        try { map = parseMap(text, mf.basename); } catch { return text; }
        for (const f of allMaps(map).flatMap((m) => Object.values(m.features))) {
          if (!f.link) continue;
          const l = stripLink(f.link);
          const [target, sub] = l.split(/(?=[#|])/);
          if (target === oldBase || target === oldNoExt || target === oldPath) {
            // only rewrite if it doesn't still resolve to some other note
            if (this.app.metadataCache.getFirstLinkpathDest(target, mf.path)) continue;
            f.link = this.app.metadataCache.fileToLinktext(file, mf.path, true) + (sub ?? "");
            changed = true;
          }
        }
        return changed ? serializeMap(map) : text;
      });
    }
  }
}

function stripLink(l: string) {
  return l.trim().replace(/^\[\[/, "").replace(/\]\]$/, "");
}

// ------------------------------------------------------------------ the editor tab

class HexmapView extends TextFileView {
  plugin: HexmapPlugin;
  editor: MapEditor | null = null;
  map: HexMap | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: HexmapPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return this.file?.basename ?? "Mapa hex"; }
  getIcon() { return "hexagon"; }

  getViewData(): string {
    return this.map ? serializeMap(this.map) : this.data;
  }

  setViewData(data: string, clear: boolean): void {
    let map: HexMap;
    try {
      map = parseMap(data, this.file?.basename ?? "Mapa");
    } catch (e) {
      this.contentEl.empty();
      this.contentEl.createEl("p", { text: `Este arquivo não é um mapa hex válido: ${(e as Error).message}` });
      this.editor = null;
      return;
    }
    this.map = map;
    if (!this.editor || clear) {
      this.editor?.destroy();
      this.contentEl.empty();
      const host = this.plugin.makeHost(() => this.file, (m) => { this.map = m; this.requestSave(); });
      this.editor = new MapEditor(this.contentEl.createDiv(), map, host);
    } else {
      this.editor.setMap(map);
    }
  }

  clear(): void {
    // setViewData(..., true) rebuilds everything
  }

  async onClose() {
    this.editor?.destroy();
    this.editor = null;
  }
}

// ------------------------------------------------------------------ read-only embed in notes

class HexmapEmbed extends MarkdownRenderChild {
  editor: MapEditor | null = null;
  constructor(el: HTMLElement, private plugin: HexmapPlugin, private target: string, private sourcePath: string, private height: number, private sub: string[] = []) {
    super(el);
  }

  file(): TFile | null {
    const app = this.plugin.app;
    const t = this.target.endsWith(`.${EXT}`) ? this.target : `${this.target}.${EXT}`;
    return app.metadataCache.getFirstLinkpathDest(t, this.sourcePath)
      ?? (app.vault.getAbstractFileByPath(normalizePath(t)) as TFile | null);
  }

  async onload() {
    await this.draw();
    this.registerEvent(this.plugin.app.vault.on("modify", (f) => { if (f.path === this.file()?.path) this.draw(); }));
  }

  async draw() {
    const file = this.file();
    if (!file) {
      this.containerEl.empty();
      this.containerEl.createEl("p", { text: `Mapa não encontrado: ${this.target}`, cls: "hexmap-error" });
      return;
    }
    let map: HexMap;
    try { map = parseMap(await this.plugin.app.vault.cachedRead(file), file.basename); }
    catch (e) { this.containerEl.setText(`Mapa inválido: ${(e as Error).message}`); return; }
    if (this.editor) { this.editor.setMap(map); return; }
    this.containerEl.empty();
    const box = this.containerEl.createDiv({ cls: "hexmap-embed" });
    box.style.height = `${this.height}px`;
    const host = this.plugin.makeHost(() => this.file(), () => {});
    this.editor = new MapEditor(box, map, host, { readOnly: true });
    if (this.sub.length) requestAnimationFrame(() => this.editor?.goTo(this.sub));
    const open = box.createEl("button", { text: "Editar", cls: "hexmap-btn hexmap-embed-edit" });
    open.onclick = () => this.plugin.app.workspace.getLeaf(true).openFile(file);
  }

  onunload() {
    this.editor?.destroy();
    this.editor = null;
  }
}

// ------------------------------------------------------------------ dialogs

class NewMapModal extends Modal {
  constructor(app: App, private done: (name: string, cols: number, rows: number, km: number) => void) {
    super(app);
  }
  onOpen() {
    const { contentEl } = this;
    this.titleEl.setText("Novo mapa hex");
    let name = "Novo mapa", cols = 40, rows = 30, km = 15;
    new Setting(contentEl).setName("Nome").addText((t) => { t.setValue(name).onChange((v) => (name = v)); t.inputEl.select(); });
    new Setting(contentEl).setName("Colunas").addText((t) => t.setValue(String(cols)).onChange((v) => (cols = Number(v))));
    new Setting(contentEl).setName("Linhas").addText((t) => t.setValue(String(rows)).onChange((v) => (rows = Number(v))));
    new Setting(contentEl).setName("km por hex").addText((t) => t.setValue(String(km)).onChange((v) => (km = Number(v))));
    new Setting(contentEl).addButton((b) => b.setButtonText("Criar").setCta().onClick(() => {
      const clean = (n: number, d: number) => (Number.isFinite(n) && n > 0 ? Math.min(400, Math.round(n)) : d);
      this.close();
      this.done((name || "Novo mapa").replace(/[\\/:*?"<>|]/g, "-"), clean(cols, 40), clean(rows, 30), km > 0 ? km : 15);
    }));
  }
  onClose() { this.contentEl.empty(); }
}

class NoteSuggest extends AbstractInputSuggest<TFile> {
  constructor(app: App, private input: HTMLInputElement, private from: () => string, private pick: (v: string) => void) {
    super(app, input);
  }
  getSuggestions(q: string): TFile[] {
    const s = q.toLowerCase();
    return this.app.vault.getMarkdownFiles()
      .filter((f) => f.path.toLowerCase().includes(s))
      .sort((a, b) => a.basename.length - b.basename.length)
      .slice(0, 30);
  }
  renderSuggestion(f: TFile, el: HTMLElement) {
    el.createDiv({ text: f.basename });
    el.createDiv({ text: f.parent?.path ?? "", cls: "hexmap-suggest-path" });
  }
  selectSuggestion(f: TFile) {
    const text = this.app.metadataCache.fileToLinktext(f, this.from(), true);
    this.pick(text);
    this.close();
  }
}
