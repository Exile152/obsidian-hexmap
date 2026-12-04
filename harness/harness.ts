// Dev harness: runs the editor in a plain browser page with a fake host.
import { newMap, parseMap, serializeMap } from "../src/model";
import { MapEditor } from "../src/editor";

const map = newMap("Teste", 40, 30, 15);
const w = window as any;
w.saved = "";
w.opened = [] as string[];
const notes = new Set(["Darsburg"]);
const editor = new MapEditor(document.getElementById("app")!, map, {
  onChange: (m) => { w.saved = serializeMap(m); },
  openLink: (l) => { w.opened.push(l); },
  linkExists: (l) => notes.has(l),
  exportPng: async (blob) => { w.pngSize = blob.size; },
  notice: (m) => console.log("notice", m),
});
w.editor = editor;
w.parseMap = parseMap;
w.serializeMap = serializeMap;
