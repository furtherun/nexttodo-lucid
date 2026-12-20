import { zh } from "./core";
import { renderIcon } from "./icons";

/* ============================================================
 * 首页长按 / 三点按钮的动作菜单：每项带图标，危险项标红。
 * 手机 / 窄屏从底部升起（底部面板），宽屏居中浮层；点遮罩、取消或 Esc 关闭。
 * （宿主的 nt.ui.choose 下拉菜单不支持图标，这里自绘以配齐图标。）
 * ========================================================== */

export type ActionMenuItem = {
  value: string;
  label: string;
  icon: string;
  danger?: boolean;
};

export type ActionMenuOpts = {
  /** 菜单顶部的标题（如被长按的列表 / 宫格名称）。 */
  title?: string;
  items: ActionMenuItem[];
};

export function openActionMenu(opts: ActionMenuOpts): Promise<string | null> {
  return new Promise((resolve) => {
    let closed = false;

    const scrim = document.createElement("div");
    scrim.className = "action-scrim";
    const panel = document.createElement("div");
    panel.className = "action-panel";
    panel.setAttribute("role", "menu");
    panel.setAttribute("aria-modal", "true");
    if (opts.title) panel.setAttribute("aria-label", opts.title);

    if (opts.title) {
      const title = document.createElement("div");
      title.className = "action-title";
      title.textContent = opts.title;
      panel.append(title);
    }

    const list = document.createElement("div");
    list.className = "action-list";
    const buttons: HTMLButtonElement[] = [];

    const finish = (value: string | null) => {
      if (closed) return;
      closed = true;
      document.removeEventListener("keydown", onKey, true);
      scrim.classList.add("closing");
      const remove = () => scrim.remove();
      window.setTimeout(remove, 190);
      resolve(value);
    };

    for (const item of opts.items) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "action-item" + (item.danger ? " danger" : "");
      b.setAttribute("role", "menuitem");
      b.dataset.value = item.value;
      const ico = document.createElement("span");
      ico.className = "action-ico";
      ico.append(renderIcon(item.icon, 19));
      const lab = document.createElement("span");
      lab.className = "action-label";
      lab.textContent = item.label;
      b.append(ico, lab);
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        finish(item.value);
      });
      list.append(b);
      buttons.push(b);
    }
    panel.append(list);

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "action-item action-cancel";
    cancel.setAttribute("role", "menuitem");
    cancel.dataset.value = "cancel";
    const cico = document.createElement("span");
    cico.className = "action-ico";
    cico.append(renderIcon("x", 18));
    const clab = document.createElement("span");
    clab.className = "action-label";
    clab.textContent = zh ? "取消" : "Cancel";
    cancel.append(cico, clab);
    cancel.addEventListener("click", (e) => {
      e.stopPropagation();
      finish(null);
    });
    panel.append(cancel);

    scrim.append(panel);
    document.body.append(scrim);

    scrim.addEventListener("pointerdown", (e) => {
      if (e.target === scrim) finish(null);
    });

    function onKey(e: KeyboardEvent): void {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        finish(null);
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const all = [...buttons, cancel];
        const cur = all.indexOf(document.activeElement as HTMLButtonElement);
        const next = e.key === "ArrowDown" ? (cur + 1) % all.length : (cur - 1 + all.length) % all.length;
        all[next]?.focus({ preventScroll: true });
      }
    }
    document.addEventListener("keydown", onKey, true);

    requestAnimationFrame(() => {
      if (!closed) buttons[0]?.focus({ preventScroll: true });
    });
  });
}
