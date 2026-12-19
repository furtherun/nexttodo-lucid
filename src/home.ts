import type { Folder, Task } from "@nexttodo/plugin";
import { makeDragSort } from "./drag";
import { actions } from "./actions";
import { refreshSearch } from "./search";
import { setFab } from "./quick-add";
import {
  zh,
  TILES,
  computeStats,
  isOpen,
  iconEl,
  emptyEl,
  cmpStr,
  type Stats,
} from "./core";

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

const statsEl = $<HTMLElement>("#stats");
const listsCard = $<HTMLElement>("#lists-card");
const editListsBtn = $<HTMLButtonElement>("#edit-lists");
const addListBtn = $<HTMLButtonElement>("#add-list");
const addListForm = $<HTMLElement>("#add-list-form");
const addListInput = $<HTMLInputElement>("#add-list-input");
const addListOk = $<HTMLElement>("#add-list-ok");
const addListCancel = $<HTMLButtonElement>("#add-list-cancel");

let editLists = false;
let renamingFolder: string | null = null;
let addingList = false;

/* ============================================================
 * 静态文案与事件
 * ========================================================== */

export function initHome(): void {
  $("#lists-title").textContent = zh ? "我的列表" : "My Lists";
  addListInput.placeholder = zh ? "新列表名称" : "New list name";
  addListInput.setAttribute("aria-label", zh ? "新列表名称" : "New list name");
  addListOk.textContent = zh ? "添加" : "Add";
  addListCancel.textContent = zh ? "取消" : "Cancel";

  editListsBtn.addEventListener("click", () => {
    editLists = !editLists;
    renamingFolder = null;
    if (editLists) addingList = false;
    void drawHome();
  });

  addListBtn.addEventListener("click", () => {
    addingList = true;
    addListInput.value = "";
    syncAddListUI();
    requestAnimationFrame(() => addListInput.focus());
  });
  addListCancel.addEventListener("click", () => {
    addingList = false;
    syncAddListUI();
  });
  addListOk.addEventListener("click", () => void createList());
    addListInput.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      void createList();
    } else if (e.key === "Escape") {
      addingList = false;
      syncAddListUI();
    }
  });
}

/* ============================================================
 * 六宫格
 * ========================================================== */

function drawTiles(stats: Stats): void {
  const dayOfMonth = new Date().getDate();
  statsEl.replaceChildren(
    ...TILES.map((tile) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tile tile-${tile.color}`;
      btn.dataset.tile = tile.id;
      btn.style.setProperty("--tint", `var(--nt-color-${tile.color})`);
      btn.setAttribute("aria-label", `${tile.title} ${tile.count(stats)}`);

      const iconBox = document.createElement("span");
      iconBox.className = "tile-icon";
      if (tile.id === "today") {
        // 今天：一枚小日历牌，日期每天自动更新
        const cal = document.createElement("span");
        cal.className = "cal";
        cal.setAttribute("aria-hidden", "true");
        const calTop = document.createElement("span");
        calTop.className = "cal-top";
        const calDay = document.createElement("span");
        calDay.className = "cal-day";
        calDay.textContent = String(dayOfMonth);
        cal.append(calTop, calDay);
        iconBox.append(cal);
      } else {
        iconBox.append(iconEl(tile.icon, 22));
      }

      const lab = document.createElement("span");
      lab.className = "tile-label";
      lab.textContent = tile.title;

      if (tile.hideCount) {
        // 「完成」默认不显示数量：可能很多，进板块里再看
        iconBox.classList.add("tile-icon-only");
        btn.append(iconBox, lab);
      } else {
        const num = document.createElement("span");
        num.className = "tile-num";
        num.textContent = String(tile.count(stats));
        btn.append(iconBox, num, lab);
      }
      btn.addEventListener("click", () => actions.open(tile.id));
      return btn;
    }),
  );
}

/* ============================================================
 * 我的列表
 * ========================================================== */

function syncAddListUI(): void {
  addListForm.hidden = !addingList;
  addListBtn.hidden = addingList || editLists;
}

function iconButton(icon: string, title: string, onClick: () => void, danger = false): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "icon-btn" + (danger ? " danger" : "");
  b.title = title;
  b.setAttribute("aria-label", title);
  b.append(iconEl(icon, 18));
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return b;
}

async function saveRename(folder: Folder, raw: string): Promise<void> {
  const name = raw.trim().slice(0, 60);
  if (!name) {
    void nt.ui.toast(zh ? "名称不能为空" : "Name can't be empty");
    return;
  }
  if (name === folder.name) {
    renamingFolder = null;
    void drawHome();
    return;
  }
  try {
    await nt.apply([{ op: "folder.update", id: folder.id, name } as never]);
    renamingFolder = null;
    void nt.ui.toast(zh ? "已保存" : "Saved");
  } catch {
    void nt.ui.toast(zh ? "重命名失败" : "Rename failed");
  }
  void drawHome();
}

async function deleteFolder(folder: Folder): Promise<void> {
  let count = 0;
  try {
    const { folders, tasks } = await nt.data();
    const ids = new Set<string>([folder.id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const f of folders) {
        if (f.parent_id && ids.has(f.parent_id) && !ids.has(f.id)) {
          ids.add(f.id);
          grew = true;
        }
      }
    }
    count = tasks.filter((t) => t.folder_id !== null && ids.has(t.folder_id)).length;
  } catch {
    count = 0;
  }
  const msg = zh
    ? `删除文件夹「${folder.name}」？${count ? `其中的 ${count} 个事项也会一起删除。` : ""}`
    : `Delete folder “${folder.name}”?${count ? ` Its ${count} tasks will be deleted too.` : ""}`;
  let ok = false;
  try {
    ok = await nt.ui.confirm(msg);
  } catch {
    return;
  }
  if (!ok) return;
  try {
    await nt.apply([{ op: "folder.delete", id: folder.id } as never]);
    void nt.ui.toast(zh ? "已删除" : "Deleted");
  } catch {
    void nt.ui.toast(zh ? "删除失败" : "Delete failed");
  }
  void drawHome();
}

function makeRenameRow(folder: Folder): HTMLElement {
  const row = document.createElement("nt-row");
  const input = document.createElement("input");
  input.type = "text";
  input.className = "rename-input";
  input.maxLength = 60;
  input.value = folder.name;
  input.setAttribute("aria-label", zh ? "列表名称" : "List name");

  const acts = document.createElement("span");
  acts.className = "folder-actions";
  acts.setAttribute("slot", "end");
  acts.append(
    iconButton("check", zh ? "保存" : "Save", () => void saveRename(folder, input.value)),
    iconButton("x", zh ? "取消" : "Cancel", () => {
      renamingFolder = null;
      void drawHome();
    }),
  );
  row.append(input, acts);
  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      void saveRename(folder, input.value);
    } else if (e.key === "Escape") {
      renamingFolder = null;
      void drawHome();
    }
  });
  requestAnimationFrame(() => input.focus());
  return row;
}

function folderRow(folder: Folder, count: number): HTMLElement {
  if (editLists && renamingFolder === folder.id) return makeRenameRow(folder);
  const row = document.createElement("nt-row");
  if (!editLists) {
    row.setAttribute("clickable", "");
    row.setAttribute("chevron", "");
  }
  const glyph = document.createElement("nt-glyph");
  glyph.setAttribute("icon", folder.icon ?? "");
  if (folder.color) glyph.setAttribute("color", folder.color);
  glyph.setAttribute("size", "22");
  const name = document.createElement("span");
  name.className = "folder-name";
  name.textContent = folder.name;
  row.append(glyph, name);

  if (editLists) {
    const acts = document.createElement("span");
    acts.className = "folder-actions";
    acts.setAttribute("slot", "end");
    const num = document.createElement("span");
    num.className = "folder-count";
    num.textContent = count ? String(count) : "";
    acts.append(
      num,
      iconButton("pencil", zh ? "重命名" : "Rename", () => {
        renamingFolder = folder.id;
        void drawHome();
      }),
      iconButton("trash-2", zh ? "删除" : "Delete", () => void deleteFolder(folder), true),
    );
    row.append(acts);
  } else {
    const num = document.createElement("span");
    num.className = "folder-count";
    num.setAttribute("slot", "end");
    num.textContent = count ? String(count) : "";
    row.append(num);
    row.addEventListener("click", () => actions.open(`folder:${folder.id}`));
  }

  // 长按 / 鼠标拖动排序（非编辑态）：把顺序写回 folder.sort_key
  if (!editLists) {
    row.dataset.id = folder.id;
    row.dataset.sortKey = folder.sort_key ?? "";
    makeDragSort({
      row,
      rowSel: "nt-row",
      dragClass: "folder-dragging",
      apply: async (changes) => {
        await nt.apply(changes.map((c) => ({ op: "folder.update", id: c.id, sort_key: c.sortKey })) as never);
      },
      onChanged: () => drawHome(),
    });
  }
  return row;
}

function drawFolders(folders: Folder[], tasks: Task[]): void {
  editListsBtn.textContent = editLists ? (zh ? "完成" : "Done") : (zh ? "编辑" : "Edit");
  syncAddListUI();

  // 按 sort_key 排（应用的手动顺序），没有 sort_key 的按名字兜底
  const ordered = [...folders].sort(
    (a, b) => cmpStr(a.sort_key ?? "", b.sort_key ?? "") || cmpStr(a.name, b.name),
  );
  const rows = ordered.map((folder) =>
    folderRow(folder, tasks.filter((t) => isOpen(t) && t.folder_id === folder.id).length),
  );
  if (!rows.length) rows.push(emptyEl("folder", zh ? "还没有列表" : "No lists yet"));
  listsCard.replaceChildren(...rows);
}

async function createList(): Promise<void> {
  const name = addListInput.value.trim().slice(0, 60);
  if (!name) {
    void nt.ui.toast(zh ? "名称不能为空" : "Name can't be empty");
    return;
  }
  try {
    await nt.apply([{ op: "folder.create", id: nt.id(), name } as never]);
  } catch {
    void nt.ui.toast(zh ? "创建失败" : "Could not create");
    return;
  }
  addListInput.value = "";
  addingList = false;
  syncAddListUI();
  void nt.ui.toast(zh ? "已添加" : "Added");
  void drawHome();
}

/* ============================================================
 * 首页绘制
 * ========================================================== */

export async function drawHome(): Promise<void> {
  const { tasks, folders } = await nt.data();
  drawTiles(computeStats(tasks));
  drawFolders(folders, tasks);
  refreshSearch("home");
  setFab({
    title: zh ? "添加事项" : "Add a task",
    composer: {},
    onAdded: () => drawHome(),
  });
}
