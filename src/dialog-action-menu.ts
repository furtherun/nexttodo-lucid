import "./dialog-base.css";
import "./dialog-action-menu.css";
import { renderIcon } from "./icons";

/* ============================================================
 * 动作菜单（plugin.json dialogs: action-menu）
 *  - 由宿主 nt.ui.dialog 盖在整个窗口上（含页面标题栏），遮罩和标题栏都归宿主
 *  - 菜单项（值、文字、图标、是否危险）从打开时的 args 传进来
 *  - 点一项 close(value) 交回；点宿主关闭 / 返回 / 取消得到 null
 * ========================================================== */

document.documentElement.classList.add("dlg-page");

type Item = { value: string; label: string; icon: string; danger?: boolean };

function readItems(): Item[] {
  const raw = nt.context?.args;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const list = (raw as { items?: unknown }).items;
  if (!Array.isArray(list)) return [];
  const out: Item[] = [];
  for (const v of list) {
    if (!v || typeof v !== "object" || Array.isArray(v)) continue;
    const o = v as Record<string, unknown>;
    if (typeof o.value !== "string" || typeof o.label !== "string" || typeof o.icon !== "string") continue;
    out.push({ value: o.value, label: o.label, icon: o.icon, ...(o.danger === true ? { danger: true } : {}) });
  }
  return out;
}

const app = document.querySelector<HTMLElement>("#app")!;
app.className = "dlg dlg-action";

const list = document.createElement("div");
list.className = "am-list";
list.setAttribute("role", "menu");

let closing = false;
for (const item of readItems()) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "am-item" + (item.danger ? " danger" : "");
  b.setAttribute("role", "menuitem");
  b.dataset.value = item.value;
  const ico = document.createElement("span");
  ico.className = "am-ico";
  ico.append(renderIcon(item.icon, 19));
  const lab = document.createElement("span");
  lab.textContent = item.label;
  b.append(ico, lab);
  b.addEventListener("click", () => {
    if (closing) return;
    closing = true;
    void nt.ui.close(item.value).catch(() => {
      closing = false;
    });
  });
  list.append(b);
}
app.replaceChildren(list);

requestAnimationFrame(() => list.querySelector<HTMLButtonElement>(".am-item")?.focus({ preventScroll: true }));
