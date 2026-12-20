import "./dialog-base.css";
import "./dialog-tags.css";
import { zh, iconEl } from "./core";

/* ============================================================
 * 「选择标签」对话框（plugin.json dialogs: tags）
 *  - 由宿主 nt.ui.dialog 盖在整个窗口上，标题栏与遮罩都是宿主的
 *  - 列出事项里用过的标签（常用在前），可多选；底部可新建标签并自动勾选
 *  - 点“确定”把选中的标签交回打开的地方（close({ tags })）；点宿主关闭则不改动
 * ========================================================== */

document.documentElement.classList.add("dlg-page");

const app = document.querySelector<HTMLElement>("#app")!;
app.className = "dlg dlg-tags";

/** 标签名清洗：去掉 # 与空白，最多 30 个字符。 */
function cleanTag(raw: string): string {
  return raw.trim().replace(/^#+/, "").replace(/\s+/g, "").slice(0, 30);
}

let selected: string[] = [];
let known: string[] = [];
let closing = false;

/** 打开时传进来的已选标签。 */
function readSelected(): string[] {
  const raw = nt.context?.args;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const list = (raw as { selected?: unknown }).selected;
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const item of list) {
    if (typeof item !== "string") continue;
    const name = cleanTag(item);
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}

selected = readSelected();
known = [...selected];

const listEl = document.createElement("div");
listEl.className = "tag-list";

const newRow = document.createElement("div");
newRow.className = "tag-new";
const newInput = document.createElement("input");
newInput.className = "tag-new-input";
newInput.type = "text";
newInput.maxLength = 30;
newInput.autocomplete = "off";
newInput.placeholder = zh ? "新标签，回车添加" : "New tag, press Enter";
newInput.setAttribute("aria-label", zh ? "新标签" : "New tag");
const addBtn = document.createElement("button");
addBtn.type = "button";
addBtn.className = "tag-new-add";
addBtn.textContent = zh ? "添加" : "Add";
newRow.append(newInput, addBtn);

const footer = document.createElement("div");
footer.className = "dlg-actions";
const doneBtn = document.createElement("button");
doneBtn.type = "button";
doneBtn.className = "dlg-btn";
footer.append(doneBtn);

app.append(listEl, newRow, footer);

function syncDone(): void {
  const n = selected.length;
  doneBtn.textContent = zh ? (n ? `确定（${n}）` : "确定") : n ? `Done (${n})` : "Done";
}

function renderList(): void {
  const scroll = listEl.scrollTop;
  if (!known.length) {
    const hint = document.createElement("div");
    hint.className = "tag-empty";
    hint.textContent = zh ? "还没有标签，在下面新建一个" : "No tags yet — create one below";
    listEl.replaceChildren(hint);
    return;
  }
  const wrap = document.createElement("div");
  wrap.className = "tag-options";
  for (const name of known) {
    const on = selected.includes(name);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tag-option" + (on ? " on" : "");
    b.setAttribute("aria-pressed", String(on));
    b.dataset.tag = name;
    if (on) b.append(iconEl("check", 14));
    const text = document.createElement("span");
    text.textContent = `#${name}`;
    b.append(text);
    b.addEventListener("click", () => {
      if (selected.includes(name)) selected = selected.filter((x) => x !== name);
      else selected = [...selected, name];
      renderList();
    });
    wrap.append(b);
  }
  listEl.replaceChildren(wrap);
  listEl.scrollTop = scroll;
  syncDone();
}

function addNew(): void {
  if (closing) return;
  const name = cleanTag(newInput.value);
  if (!name) {
    void nt.ui.toast(zh ? "请输入标签名" : "Enter a tag name");
    newInput.focus();
    return;
  }
  if (/^\d+$/.test(name)) {
    void nt.ui.toast(zh ? "标签不能只由数字组成" : "A tag can't be only digits");
    newInput.focus();
    return;
  }
  if (!known.includes(name)) known = [name, ...known];
  if (!selected.includes(name)) selected = [...selected, name];
  newInput.value = "";
  renderList();
  newInput.focus();
}

addBtn.addEventListener("click", addNew);
newInput.addEventListener("keydown", (e) => {
  if (e.isComposing) return;
  if (e.key === "Enter") {
    e.preventDefault();
    addNew();
  }
});

doneBtn.addEventListener("click", () => {
  if (closing) return;
  closing = true;
  doneBtn.disabled = true;
  void nt.ui.close({ tags: [...selected] }).catch(() => {
    closing = false;
    doneBtn.disabled = false;
  });
});

renderList();

// 用事项里出现过的标签补齐列表：常用的排前面，已选中的新标签保持在前面
void nt
  .data()
  .then(({ tasks }) => {
    const counts = new Map<string, number>();
    for (const t of tasks) {
      for (const raw of Array.isArray(t.tags) ? t.tags : []) {
        const tag = cleanTag(raw);
        if (tag) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    const used = [...counts.keys()].sort(
      (a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b, "zh-Hans-CN"),
    );
    known = [...selected.filter((x) => !used.includes(x)), ...used];
    renderList();
  })
  .catch(() => {
    /* 读取失败时仍可新设标签 */
  });
