import "./dialog-base.css";
import "./dialog-folders.css";
import { zh, cmpStr } from "./core";

/* ============================================================
 * 「选择列表」对话框（plugin.json dialogs: pick-folder）
 *  - 由宿主 nt.ui.dialog 盖在整个窗口上，标题栏与遮罩都是宿主的
 *  - 顶部可选「根目录」（不放进任何列表）；中间列出全部列表；最后是「添加清单」
 *  - 点列表 / 根目录立即选中并关闭；添加新清单后自动选中并关闭
 * ========================================================== */

document.documentElement.classList.add("dlg-page");

const app = document.querySelector<HTMLElement>("#app")!;
app.className = "dlg dlg-folders";

function cleanName(raw: string): string {
  return raw.trim().slice(0, 60);
}

let selected = "";
{
  const raw = nt.context?.args;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const sel = (raw as { selected?: unknown }).selected;
    if (typeof sel === "string") selected = sel;
  }
}

let closing = false;
let creating = false;

function closeWith(folderId: string): void {
  if (closing) return;
  closing = true;
  void nt.ui.close({ folderId }).catch(() => {
    closing = false;
  });
}

const listEl = document.createElement("div");
listEl.className = "folder-picker-list";

const newRow = document.createElement("div");
newRow.className = "folder-new";
const newInput = document.createElement("input");
newInput.className = "folder-new-input";
newInput.type = "text";
newInput.maxLength = 60;
newInput.autocomplete = "off";
newInput.placeholder = zh ? "新清单名称，回车添加" : "New list name, press Enter";
newInput.setAttribute("aria-label", zh ? "新清单名称" : "New list name");
const addBtn = document.createElement("button");
addBtn.type = "button";
addBtn.className = "folder-new-add";
addBtn.textContent = zh ? "添加清单" : "Add list";
newRow.append(newInput, addBtn);

app.append(listEl, newRow);

function glyphFor(folder: { icon?: string | null; color?: string | null }): HTMLElement {
  const glyph = document.createElement("nt-glyph");
  glyph.setAttribute("icon", folder.icon ?? "");
  if (folder.color) glyph.setAttribute("color", folder.color);
  glyph.setAttribute("size", "22");
  glyph.setAttribute("aria-hidden", "true");
  return glyph;
}

function optionRow(opts: {
  id: string;
  label: string;
  sub?: string;
  glyph?: HTMLElement;
  on: boolean;
}): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "folder-option" + (opts.on ? " on" : "");
  b.dataset.folderId = opts.id;
  b.setAttribute("aria-pressed", String(opts.on));

  const iconWrap = document.createElement("span");
  iconWrap.className = "folder-option-icon";
  if (opts.glyph) iconWrap.append(opts.glyph);
  else iconWrap.append(document.createElement("nt-icon"));

  const text = document.createElement("span");
  text.className = "folder-option-text";
  const name = document.createElement("span");
  name.className = "folder-option-name";
  name.textContent = opts.label;
  text.append(name);
  if (opts.sub) {
    const sub = document.createElement("span");
    sub.className = "folder-option-sub";
    sub.textContent = opts.sub;
    text.append(sub);
  }

  b.append(iconWrap, text);
  if (opts.on) {
    const check = document.createElement("nt-icon");
    check.setAttribute("name", "check");
    check.setAttribute("size", "18");
    check.setAttribute("aria-hidden", "true");
    check.className = "folder-option-check";
    b.append(check);
  }
  b.addEventListener("click", () => closeWith(opts.id));
  return b;
}

function renderList(folders: { id: string; name: string; parent_id?: string | null; color?: string | null; icon?: string | null; sort_key?: string | null }[]): void {
  const scroll = listEl.scrollTop;
  const nodes: HTMLElement[] = [];

  // 根目录：不放进任何列表（应用里的顶层）
  nodes.push(
    optionRow({
      id: "",
      label: zh ? "根目录" : "Top level",
      sub: zh ? "不设列表" : "No list",
      glyph: (() => {
        const g = document.createElement("nt-glyph");
        g.setAttribute("icon", "folder");
        g.setAttribute("size", "22");
        g.setAttribute("aria-hidden", "true");
        return g;
      })(),
      on: selected === "",
    }),
  );

  const ordered = [...folders].sort(
    (a, b) => cmpStr(a.sort_key ?? "", b.sort_key ?? "") || cmpStr(a.name, b.name),
  );
  for (const f of ordered) {
    nodes.push(
      optionRow({
        id: f.id,
        label: f.name,
        glyph: glyphFor(f),
        on: selected === f.id,
      }),
    );
  }

  listEl.replaceChildren(...nodes);
  listEl.scrollTop = scroll;
}

async function addList(): Promise<void> {
  if (creating) return;
  const name = cleanName(newInput.value);
  if (!name) {
    void nt.ui.toast(zh ? "请输入清单名称" : "Enter a list name");
    newInput.focus();
    return;
  }
  creating = true;
  addBtn.disabled = true;
  const id = nt.id();
  try {
    await nt.apply([{ op: "folder.create", id, name } as never]);
  } catch {
    creating = false;
    addBtn.disabled = false;
    void nt.ui.toast(zh ? "创建失败" : "Could not create");
    newInput.focus();
    return;
  }
  creating = false;
  addBtn.disabled = false;
  closeWith(id);
}

addBtn.addEventListener("click", () => void addList());
newInput.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Enter") {
    e.preventDefault();
    void addList();
  }
});

void nt
  .data()
  .then(({ folders }) => renderList(folders))
  .catch(() => renderList([]));
