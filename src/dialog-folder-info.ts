import "./dialog-base.css";
import "./dialog-folder-info.css";
import type { FolderColor, FolderIcon } from "@nexttodo/plugin";
import { zh, colorValue, isOpen } from "./core";
import { renderIcon } from "./icons";

/* ============================================================
 * 「列表简介」对话框（plugin.json dialogs: folder-info）
 *  - 由宿主 nt.ui.dialog 盖在整个窗口上（标题栏、遮罩、手机底部面板都是宿主的）
 *  - 顶部展示列表图标、名称与事项数
 *  - 可改名、写简介；「颜色与图标」调用应用官方外观选择器（nt.ui.pickLook）
 *  - 保存时一次性写回 folder.update（name / description / color / icon）
 * ========================================================== */

document.documentElement.classList.add("dlg-page");

const app = document.querySelector<HTMLElement>("#app")!;
app.className = "dlg dlg-folderinfo";

function readId(): string {
  const raw = nt.context?.args;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const id = (raw as { id?: unknown }).id;
    if (typeof id === "string") return id;
  }
  return "";
}

let closing = false;
function close(result: { saved: boolean } | null = null): void {
  if (closing) return;
  closing = true;
  void nt.ui.close(result).catch(() => {
    closing = false;
  });
}

function glyphEl(icon: string | null, color: string | null, size: number): HTMLElement {
  const g = document.createElement("nt-glyph");
  g.setAttribute("icon", icon ?? "");
  if (color) g.setAttribute("color", color);
  g.setAttribute("size", String(size));
  g.setAttribute("aria-hidden", "true");
  return g;
}

type FolderRow = {
  id: string;
  name: string;
  description?: string | null;
  color?: string | null;
  icon?: string | null;
};

async function boot(): Promise<void> {
  const folderId = readId();
  let folder: FolderRow | undefined;
  let openCount = 0;
  let totalCount = 0;
  try {
    const data = await nt.data();
    const f = data.folders.find((x) => x.id === folderId);
    if (f) {
      folder = {
        id: f.id,
        name: f.name,
        description: f.description ?? "",
        color: f.color ?? null,
        icon: f.icon ?? null,
      };
      const mine = data.tasks.filter((t) => t.folder_id === folderId);
      openCount = mine.filter(isOpen).length;
      totalCount = mine.length;
    }
  } catch {
    folder = undefined;
  }

  if (!folder) {
    const empty = document.createElement("div");
    empty.className = "fi-missing";
    const ico = document.createElement("span");
    ico.className = "fi-missing-ico";
    ico.append(renderIcon("info", 26));
    const text = document.createElement("p");
    text.textContent = zh ? "这个列表已经不存在了" : "This list no longer exists";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dlg-btn ghost";
    btn.append(renderIcon("x", 17), document.createTextNode(zh ? "关闭" : "Close"));
    btn.addEventListener("click", () => close(null));
    empty.append(ico, text, btn);
    app.replaceChildren(empty);
    return;
  }

  const original = {
    name: folder.name,
    description: folder.description ?? "",
    color: folder.color ?? null,
    icon: folder.icon ?? null,
  };
  let curColor: string | null = original.color;
  let curIcon: string | null = original.icon;

  /* ---- 顶部图标预览 + 名称 + 事项数 ---- */
  const hero = document.createElement("div");
  hero.className = "fi-hero";
  const avatar = document.createElement("span");
  avatar.className = "fi-avatar";
  const heroText = document.createElement("div");
  heroText.className = "fi-hero-text";
  const heroName = document.createElement("span");
  heroName.className = "fi-hero-name";
  const heroMeta = document.createElement("span");
  heroMeta.className = "fi-hero-meta";
  heroMeta.textContent = zh
    ? `${openCount} 项未完成 · 共 ${totalCount} 项`
    : `${openCount} open · ${totalCount} total`;
  heroText.append(heroName, heroMeta);
  hero.append(avatar, heroText);

  /* ---- 表单 ---- */
  const form = document.createElement("div");
  form.className = "fi-form";

  const makeField = (label: string, control: HTMLElement, extraClass = ""): HTMLElement => {
    const f = document.createElement("label");
    f.className = "fi-field" + (extraClass ? ` ${extraClass}` : "");
    const lab = document.createElement("span");
    lab.className = "fi-label";
    lab.textContent = label;
    f.append(lab, control);
    return f;
  };

  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.className = "fi-input";
  nameInput.maxLength = 60;
  nameInput.autocomplete = "off";
  nameInput.value = original.name;
  nameInput.placeholder = zh ? "列表名称" : "List name";
  nameInput.setAttribute("aria-label", zh ? "列表名称" : "List name");

  const descInput = document.createElement("textarea");
  descInput.className = "fi-textarea";
  descInput.rows = 3;
  descInput.maxLength = 500;
  descInput.value = original.description;
  descInput.placeholder = zh
    ? "写点说明，方便回顾这个列表（可选）"
    : "Add a short note about this list (optional)";
  descInput.setAttribute("aria-label", zh ? "列表简介" : "List notes");

  /* 外观：调用应用官方的颜色与图标选择器 */
  const lookBtn = document.createElement("button");
  lookBtn.type = "button";
  lookBtn.className = "fi-look";
  const lookIco = document.createElement("span");
  lookIco.className = "fi-look-ico";
  const lookText = document.createElement("span");
  lookText.className = "fi-look-text";
  const lookTitle = document.createElement("span");
  lookTitle.className = "fi-look-title";
  lookTitle.textContent = zh ? "颜色与图标" : "Colour & icon";
  const lookSub = document.createElement("span");
  lookSub.className = "fi-look-sub";
  lookSub.textContent = zh ? "使用应用的外观选择器" : "Uses the app's look picker";
  lookText.append(lookTitle, lookSub);
  const lookGo = document.createElement("span");
  lookGo.className = "fi-look-go";
  lookGo.append(renderIcon("chevron-right", 18));
  lookBtn.append(lookIco, lookText, lookGo);

  /* ---- 底部按钮 ---- */
  const actions = document.createElement("div");
  actions.className = "dlg-actions fi-actions";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "dlg-btn ghost";
  cancelBtn.append(renderIcon("x", 17), document.createTextNode(zh ? "取消" : "Cancel"));
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "dlg-btn";
  saveBtn.append(renderIcon("check", 18), document.createTextNode(zh ? "保存" : "Save"));
  actions.append(cancelBtn, saveBtn);

  const paintLook = () => {
    avatar.style.setProperty("--tint", colorValue(curColor));
    avatar.replaceChildren(glyphEl(curIcon, curColor, 32));
    lookIco.replaceChildren(glyphEl(curIcon, curColor, 24));
    const name = nameInput.value.trim() || original.name;
    heroName.textContent = name;
  };

  nameInput.addEventListener("input", paintLook);
  lookBtn.addEventListener("click", async () => {
    let picked: { color?: string | null; icon?: string | null } | null = null;
    try {
      picked = await nt.ui.pickLook({
        name: nameInput.value.trim() || original.name,
        color: curColor as FolderColor | null,
        icon: curIcon as FolderIcon | null,
      });
    } catch {
      void nt.ui.toast(zh ? "外观选择器没有打开" : "Couldn't open the look picker");
      return;
    }
    if (!picked) return;
    curColor = picked.color ?? null;
    curIcon = picked.icon ?? null;
    paintLook();
  });

  let saving = false;
  const save = async () => {
    if (saving) return;
    const name = nameInput.value.trim().slice(0, 60);
    if (!name) {
      void nt.ui.toast(zh ? "名称不能为空" : "Name can't be empty");
      nameInput.focus();
      return;
    }
    const description = descInput.value;
    const patch: Record<string, unknown> = { op: "folder.update", id: folder!.id };
    let changed = false;
    if (name !== original.name) {
      patch.name = name;
      changed = true;
    }
    if (description !== original.description) {
      patch.description = description;
      changed = true;
    }
    if (curColor !== original.color) {
      patch.color = curColor;
      changed = true;
    }
    if (curIcon !== original.icon) {
      patch.icon = curIcon;
      changed = true;
    }
    if (!changed) {
      close(null);
      return;
    }
    saving = true;
    saveBtn.disabled = true;
    try {
      await nt.apply([patch as never]);
    } catch {
      saving = false;
      saveBtn.disabled = false;
      void nt.ui.toast(zh ? "保存失败" : "Couldn't save");
      return;
    }
    void nt.ui.toast(zh ? "已保存" : "Saved");
    close({ saved: true });
  };

  cancelBtn.addEventListener("click", () => close(null));
  saveBtn.addEventListener("click", () => void save());
  nameInput.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      void save();
    }
  });

  form.append(
    makeField(zh ? "名称" : "Name", nameInput),
    makeField(zh ? "外观" : "Look", lookBtn),
    makeField(zh ? "简介" : "Notes", descInput),
  );
  app.append(hero, form, actions);
  paintLook();
}

void boot();
