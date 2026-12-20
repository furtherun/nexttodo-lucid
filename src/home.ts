import type { Folder, Task } from "@nexttodo/plugin";
import { generateNKeysBetween } from "fractional-indexing";
import { makeDragSort } from "./drag";
import { actions } from "./actions";
import { clearSearch, refreshSearch } from "./search";
import { setFab } from "./quick-add";
import { openActionMenu } from "./menu";
import { renderIcon } from "./icons";
import { readDeleted, clearDeletedWithConfirm } from "./deleted-store";
import {
  zh,
  TILES,
  computeStats,
  isOpen,
  iconEl,
  emptyEl,
  cmpStr,
  colorValue,
  readGridConfig,
  writeGridConfig,
  withGridOrder,
  attachLongPress,
  type Stats,
  type GridConfig,
  type Tile,
} from "./core";

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

const statsEl = $<HTMLElement>("#stats");
const homeTop = $<HTMLElement>("#home-top");
const homeMoreBtn = $<HTMLButtonElement>("#home-more");
const homeEditBar = $<HTMLElement>("#home-edit-bar");
const homeEditTitle = $<HTMLElement>("#home-edit-title");
const homeEditDone = $<HTMLButtonElement>("#home-edit-done");
const homeEditDoneText = $<HTMLElement>("#home-edit-done-text");
const homeNormal = $<HTMLElement>("#home-normal");
const homeEditEl = $<HTMLElement>("#home-edit");
const listsCard = $<HTMLElement>("#lists-card");
const addListBtn = $<HTMLButtonElement>("#add-list");
const addListForm = $<HTMLElement>("#add-list-form");
const addListInput = $<HTMLInputElement>("#add-list-input");
const addListOk = $<HTMLElement>("#add-list-ok");
const addListCancel = $<HTMLButtonElement>("#add-list-cancel");

/** 首页是否处于「编辑列表」模式（管理宫格显示与我的列表）。 */
let editing = false;
/** 是否正在输入新列表名称（普通与编辑模式共用）。 */
let addingList = false;
/** 编辑模式里就地添加列表的表单（节点复用，重绘不丢已输入的字）。 */
let editAddForm: HTMLElement | null = null;
let editAddInput: HTMLInputElement | null = null;

const sortFolders = (a: Folder, b: Folder): number =>
  cmpStr(a.sort_key ?? "", b.sort_key ?? "") || cmpStr(a.name, b.name);

/* ============================================================
 * 静态文案与事件
 * ========================================================== */

export function initHome(): void {
  $("#lists-title").textContent = zh ? "我的列表" : "My Lists";
  addListInput.placeholder = zh ? "新列表名称" : "New list name";
  addListInput.setAttribute("aria-label", zh ? "新列表名称" : "New list name");
  addListOk.textContent = zh ? "添加" : "Add";
  addListCancel.textContent = zh ? "取消" : "Cancel";
  homeEditTitle.textContent = zh ? "编辑列表" : "Edit lists";
  homeEditDoneText.textContent = zh ? "完成" : "Done";
  homeMoreBtn.setAttribute("aria-label", zh ? "更多" : "More");

  // 顶部三点：编辑列表 / 添加列表
  homeMoreBtn.addEventListener("click", async () => {
    const pick = await openActionMenu({
      title: zh ? "首页管理" : "Home",
      items: [
        { value: "edit", label: zh ? "编辑列表" : "Edit lists", icon: "pencil" },
        { value: "add", label: zh ? "添加列表" : "Add list", icon: "plus" },
      ],
    });
    if (pick === "edit") {
      editing = true;
      addingList = false;
      void drawHome();
    } else if (pick === "add") {
      addingList = true;
      syncAddListUI();
      requestAnimationFrame(() => addListInput.focus());
    }
  });

  homeEditDone.addEventListener("click", () => {
    editing = false;
    addingList = false;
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
    addListInput.value = "";
    syncAddListUI();
  });
  addListOk.addEventListener("click", () => void submitNormalAdd());
  addListInput.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      void submitNormalAdd();
    } else if (e.key === "Escape") {
      addingList = false;
      syncAddListUI();
    }
  });

  ensureEditAddForm();
}

/* ============================================================
 * 添加列表
 * ========================================================== */

async function createList(nameRaw: string): Promise<boolean> {
  const name = nameRaw.trim().slice(0, 60);
  if (!name) {
    void nt.ui.toast(zh ? "名称不能为空" : "Name can't be empty");
    return false;
  }
  try {
    await nt.apply([{ op: "folder.create", id: nt.id(), name } as never]);
  } catch {
    void nt.ui.toast(zh ? "创建失败" : "Could not create");
    return false;
  }
  void nt.ui.toast(zh ? "已添加" : "Added");
  return true;
}

async function submitNormalAdd(): Promise<void> {
  if (await createList(addListInput.value)) {
    addListInput.value = "";
    addingList = false;
    syncAddListUI();
    void drawHome();
  }
}

function syncAddListUI(): void {
  addListForm.hidden = !(addingList && !editing);
  addListBtn.hidden = addingList || editing;
}

function ensureEditAddForm(): void {
  if (editAddForm) return;
  const form = document.createElement("div");
  form.className = "add-form edit-add-form";
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = 60;
  input.autocomplete = "off";
  input.placeholder = zh ? "新列表名称" : "New list name";
  input.setAttribute("aria-label", zh ? "新列表名称" : "New list name");
  const ok = document.createElement("nt-button");
  ok.textContent = zh ? "添加" : "Add";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "link";
  cancel.textContent = zh ? "取消" : "Cancel";

  const submit = async () => {
    if (await createList(input.value)) {
      input.value = "";
      addingList = false;
      void drawHome();
    }
  };
  ok.addEventListener("click", () => void submit());
  cancel.addEventListener("click", () => {
    addingList = false;
    input.value = "";
    void drawHome();
  });
  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      void submit();
    } else if (e.key === "Escape") {
      addingList = false;
      input.value = "";
      void drawHome();
    }
  });
  form.append(input, ok, cancel);
  editAddForm = form;
  editAddInput = input;
}

/* ============================================================
 * 六宫格（预设宫格 + 置顶到宫格的列表）
 * ========================================================== */

/** 预设宫格：长按弹出菜单可隐藏。 */
function presetTile(tile: Tile, stats: Stats): HTMLElement {
  const dayOfMonth = new Date().getDate();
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
  attachLongPress(btn, () => void openPresetMenu(tile));
  return btn;
}

/** 置顶到宫格的列表：同样的宫格样式，图标用列表自己的文件夹图标。 */
function folderTile(folder: Folder, tasks: Task[]): HTMLElement {
  const count = tasks.filter((t) => isOpen(t) && t.folder_id === folder.id).length;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "tile tile-folder";
  btn.dataset.tile = `folder:${folder.id}`;
  btn.dataset.folderId = folder.id;
  btn.style.setProperty("--tint", colorValue(folder.color));
  btn.setAttribute("aria-label", `${folder.name} ${count}`);

  const iconBox = document.createElement("span");
  iconBox.className = "tile-icon";
  const glyph = document.createElement("nt-glyph");
  glyph.setAttribute("icon", folder.icon ?? "");
  glyph.setAttribute("size", "22");
  iconBox.append(glyph);

  const num = document.createElement("span");
  num.className = "tile-num";
  num.textContent = String(count);

  const lab = document.createElement("span");
  lab.className = "tile-label";
  lab.textContent = folder.name;

  btn.append(iconBox, num, lab);
  btn.addEventListener("click", () => actions.open(`folder:${folder.id}`));
  attachLongPress(btn, () => void openFolderTileMenu(folder));
  return btn;
}

function drawTiles(stats: Stats, folders: Folder[], tasks: Task[], grid: GridConfig): void {
  const nodes: HTMLElement[] = [];
  // 严格按配置里的宫格顺序：预设宫格与置顶列表可交错排列（隐藏的预设保留位置）
  for (const id of grid.order) {
    const tile = TILES.find((t) => t.id === id);
    if (tile) {
      if (!grid.hidden.includes(tile.id)) nodes.push(presetTile(tile, stats));
      continue;
    }
    const folder = folders.find((f) => f.id === id);
    if (folder) nodes.push(folderTile(folder, tasks));
  }
  statsEl.replaceChildren(...nodes);
  statsEl.hidden = nodes.length === 0;
}

/* ---------- 长按菜单：预设宫格隐藏 / 列表置顶、简介、删除 ---------- */

async function openPresetMenu(tile: Tile): Promise<void> {
  const pick = await openActionMenu({
    title: tile.title,
    items: [{ value: "hide", label: zh ? "隐藏" : "Hide", icon: "eye-off" }],
  });
  if (pick === "hide") await hidePresetTile(tile);
}

async function openFolderTileMenu(folder: Folder): Promise<void> {
  const pick = await openActionMenu({
    title: folder.name,
    items: [
      { value: "info", label: zh ? "列表简介" : "List details", icon: "info" },
      { value: "hide", label: zh ? "隐藏" : "Hide", icon: "eye-off" },
    ],
  });
  if (pick === "info") await openFolderInfo(folder);
  else if (pick === "hide") await toggleFolderPin(folder);
}

async function openFolderMenu(folder: Folder): Promise<void> {
  const grid = await readGridConfig();
  const pinned = grid.pinned.includes(folder.id);
  const pick = await openActionMenu({
    title: folder.name,
    items: [
      {
        value: "pin",
        label: pinned ? (zh ? "取消置顶" : "Unpin from grid") : zh ? "置顶到宫格" : "Pin to grid",
        icon: "pin",
      },
      { value: "info", label: zh ? "列表简介" : "List details", icon: "info" },
      { value: "delete", label: zh ? "删除列表" : "Delete list", icon: "trash-2", danger: true },
    ],
  });
  if (pick === "pin") await toggleFolderPin(folder);
  else if (pick === "info") await openFolderInfo(folder);
  else if (pick === "delete") await deleteFolder(folder);
}

async function hidePresetTile(tile: Tile): Promise<void> {
  const cfg = await readGridConfig();
  if (cfg.hidden.includes(tile.id)) return;
  await writeGridConfig({ ...cfg, hidden: [...cfg.hidden, tile.id] });
  void nt.ui.toast(
    zh
      ? `已隐藏「${tile.title}」，可在右上角“…”→“编辑列表”里重新显示`
      : `“${tile.title}” hidden — bring it back from “…” → Edit lists`,
  );
  void drawHome();
}

async function toggleFolderPin(folder: Folder): Promise<void> {
  const cfg = await readGridConfig();
  const pinned = cfg.pinned.includes(folder.id)
    ? cfg.pinned.filter((id) => id !== folder.id)
    : [...cfg.pinned, folder.id];
  await writeGridConfig({ ...cfg, pinned });
  const on = pinned.includes(folder.id);
  void nt.ui.toast(
    on
      ? zh
        ? `已把「${folder.name}」置顶到宫格`
        : `Pinned “${folder.name}” to the grid`
      : zh
        ? `已把「${folder.name}」从宫格移除`
        : `Removed “${folder.name}” from the grid`,
  );
  void drawHome();
}

async function openFolderInfo(folder: Folder): Promise<void> {
  try {
    await nt.ui.dialog("folder-info", {
      title: zh ? "列表简介" : "List details",
      args: { id: folder.id },
    });
  } catch {
    /* 对话框没打开：忽略 */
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
    const cfg = await readGridConfig();
    if (cfg.pinned.includes(folder.id)) {
      await writeGridConfig({ ...cfg, pinned: cfg.pinned.filter((id) => id !== folder.id) });
    }
    void nt.ui.toast(zh ? "已删除" : "Deleted");
  } catch {
    void nt.ui.toast(zh ? "删除失败" : "Delete failed");
  }
  void drawHome();
}

/* ============================================================
 * 我的列表（普通模式）
 * ========================================================== */

function folderRow(folder: Folder, count: number): HTMLElement {
  const row = document.createElement("nt-row");
  row.setAttribute("clickable", "");
  row.setAttribute("chevron", "");
  const glyph = document.createElement("nt-glyph");
  glyph.setAttribute("icon", folder.icon ?? "");
  if (folder.color) glyph.setAttribute("color", folder.color);
  glyph.setAttribute("size", "22");
  const name = document.createElement("span");
  name.className = "folder-name";
  name.textContent = folder.name;
  const num = document.createElement("span");
  num.className = "folder-count";
  num.setAttribute("slot", "end");
  num.textContent = count ? String(count) : "";
  row.append(glyph, name, num);
  row.addEventListener("click", () => actions.open(`folder:${folder.id}`));

  // 鼠标拖动排序；长按（触屏或按住）弹菜单：置顶 / 列表简介 / 删除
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
    holdAction: () => void openFolderMenu(folder),
  });
  return row;
}

/* ---------- 最近删除：默认列表，只在有缓存时出现，强制排在我的列表最下面 ---------- */

function recentRow(count: number): HTMLElement {
  // 与「我的列表」里的文件夹行一样用宿主 nt-row（同样的左右留白、间距、end 槽与右侧箭头），
  // 数字与 > 符号自然与其它列表行对齐
  const row = document.createElement("nt-row");
  row.setAttribute("clickable", "");
  row.setAttribute("chevron", "");
  row.className = "recent-row";
  row.dataset.recent = "1";
  const ico = document.createElement("span");
  ico.className = "recent-ico";
  ico.setAttribute("aria-hidden", "true");
  ico.append(renderIcon("trash-2", 22));
  const name = document.createElement("span");
  name.className = "folder-name";
  name.textContent = zh ? "最近删除" : "Recently Deleted";
  const num = document.createElement("span");
  num.className = "folder-count";
  num.setAttribute("slot", "end");
  num.textContent = String(count);
  row.append(ico, name, num);
  row.setAttribute("aria-label", zh ? `最近删除 ${count} 项` : `Recently Deleted ${count}`);
  row.addEventListener("click", () => actions.open("trash"));
  attachLongPress(row, () => void openRecentMenu());
  return row;
}

async function openRecentMenu(): Promise<void> {
  const pick = await openActionMenu({
    title: zh ? "最近删除" : "Recently Deleted",
    items: [{ value: "clear", label: zh ? "全部删除" : "Delete all", icon: "trash-2", danger: true }],
  });
  if (pick !== "clear") return;
  const cleared = await clearDeletedWithConfirm();
  if (cleared) void drawHome();
}

function drawFolders(folders: Folder[], tasks: Task[], recentCount: number): void {
  syncAddListUI();
  const ordered = [...folders].sort(sortFolders);
  const rows = ordered.map((folder) =>
    folderRow(folder, tasks.filter((t) => isOpen(t) && t.folder_id === folder.id).length),
  );
  if (!rows.length && !recentCount) rows.push(emptyEl("folder", zh ? "还没有列表" : "No lists yet"));
  // 最近删除只在有内容时显示，且永远排在所有列表之后（不参与拖动、不可置顶）
  if (recentCount > 0) rows.push(recentRow(recentCount));
  listsCard.replaceChildren(...rows);
}

/* ============================================================
 * 编辑列表模式：宫格（含隐藏项）与我的列表合成一列，圈勾控制显示/隐藏，
 * 列表可拖到上方宫格区置顶，左侧垃圾桶删除（先确认）。
 * ========================================================== */

type EditGroup = "grid" | "lists";

function editSecHead(iconName: string, title: string, meta?: string): HTMLElement {
  const head = document.createElement("div");
  head.className = "edit-sec-head";
  const ico = document.createElement("span");
  ico.className = "edit-sec-ico";
  ico.append(renderIcon(iconName, 17));
  const label = document.createElement("span");
  label.className = "edit-sec-title";
  label.textContent = title;
  head.append(ico, label);
  if (meta) {
    const m = document.createElement("span");
    m.className = "edit-sec-meta";
    m.textContent = meta;
    head.append(m);
  }
  return head;
}

function checkButton(on: boolean, label: string): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "edit-check" + (on ? " on" : "");
  b.setAttribute("aria-pressed", String(on));
  b.setAttribute("aria-label", label);
  b.title = label;
  const ring = document.createElement("span");
  ring.className = "edit-ring";
  ring.setAttribute("aria-hidden", "true");
  if (on) ring.append(renderIcon("check", 14));
  b.append(ring);
  return b;
}

function deleteButton(folder: Folder): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "edit-del";
  const label = zh ? `删除列表「${folder.name}」` : `Delete list “${folder.name}”`;
  b.title = label;
  b.setAttribute("aria-label", label);
  b.append(renderIcon("circle-minus", 20));
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    void deleteFolder(folder);
  });
  return b;
}

function editRow(opts: {
  kind: "preset" | "folder";
  id: string;
  name: string;
  /** 行首圈勾是否勾上（仅当提供 onToggle 时显示圈勾）。 */
  on?: boolean;
  iconNode: HTMLElement;
  folder?: Folder;
  pinned?: boolean;
  /**
   * 提供时在行首显示圈勾，含义只有一种：是否在主界面显示（置顶列表则点它移出宫格）。
   * 「我的列表」里的普通列表不传，行首只留删除按钮。
   */
  onToggle?: () => void;
  /** 列表行右侧的简介快捷按钮（打开「列表简介」对话框）。 */
  onInfo?: () => void;
  onHandleDown?: (e: PointerEvent, row: HTMLElement) => void;
}): HTMLElement {
  const row = document.createElement("div");
  row.className = "edit-row";
  row.dataset.kind = opts.kind;
  row.dataset.id = opts.id;
  if (opts.kind === "folder") row.dataset.pinned = opts.pinned ? "1" : "0";

  let chk: HTMLButtonElement | null = null;
  if (opts.onToggle) {
    const isOn = Boolean(opts.on);
    const toggleLabel =
      opts.kind === "preset"
        ? isOn
          ? zh
            ? `隐藏「${opts.name}」宫格`
            : `Hide “${opts.name}” tile`
          : zh
            ? `显示「${opts.name}」宫格`
            : `Show “${opts.name}” tile`
        : isOn
          ? zh
            ? `把「${opts.name}」移出宫格`
            : `Remove “${opts.name}” from the grid`
          : zh
            ? `把「${opts.name}」添加到宫格`
            : `Add “${opts.name}” to the grid`;
    chk = checkButton(isOn, toggleLabel);
    chk.addEventListener("click", (e) => {
      e.stopPropagation();
      opts.onToggle!();
    });
  }

  const label = document.createElement("span");
  label.className = "edit-name";
  label.textContent = opts.name;

  const tail = document.createElement("span");
  tail.className = "edit-tail";
  if (opts.onInfo) {
    const info = document.createElement("button");
    info.type = "button";
    info.className = "edit-info";
    const ilabel = zh ? `查看「${opts.name}」的列表简介` : `List details for “${opts.name}”`;
    info.title = ilabel;
    info.setAttribute("aria-label", ilabel);
    info.append(renderIcon("info", 19));
    info.addEventListener("click", (e) => {
      e.stopPropagation();
      opts.onInfo!();
    });
    tail.append(info);
  }
  if (opts.onHandleDown) {
    const handle = document.createElement("button");
    handle.type = "button";
    handle.className = "edit-handle";
    const hlabel = zh ? `拖动「${opts.name}」调整位置` : `Drag “${opts.name}” to move`;
    handle.title = hlabel;
    handle.setAttribute("aria-label", hlabel);
    handle.append(renderIcon("grip-vertical", 18));
    handle.addEventListener("pointerdown", (e) => opts.onHandleDown!(e, row));
    tail.append(handle);
  }

  // 行首只放一种主操作，位置完全一致：宫格区是圈勾，我的列表是删除（红色减号）
  const lead = chk ?? (opts.kind === "folder" && opts.folder ? deleteButton(opts.folder) : null);
  if (lead) row.append(lead, opts.iconNode, label, tail);
  else row.append(opts.iconNode, label, tail);
  return row;
}

function presetIconBox(tile: Tile): HTMLElement {
  const box = document.createElement("span");
  box.className = "edit-ico preset";
  box.style.setProperty("--tint", `var(--nt-color-${tile.color})`);
  box.append(iconEl(tile.icon, 18));
  return box;
}

function folderIconBox(folder: Folder): HTMLElement {
  const box = document.createElement("span");
  box.className = "edit-ico";
  const glyph = document.createElement("nt-glyph");
  glyph.setAttribute("icon", folder.icon ?? "");
  if (folder.color) glyph.setAttribute("color", folder.color);
  glyph.setAttribute("size", "26");
  glyph.setAttribute("aria-hidden", "true");
  box.append(glyph);
  return box;
}

function drawEdit(grid: GridConfig, folders: Folder[]): void {
  ensureEditAddForm();
  const ordered = [...folders].sort(sortFolders);
  const pinnedSet = new Set(grid.pinned);
  const pinnedFolders = grid.pinned
    .map((id) => folders.find((f) => f.id === id))
    .filter((f): f is Folder => Boolean(f));
  const unpinnedFolders = ordered.filter((f) => !pinnedSet.has(f.id));
  const visiblePresets = TILES.filter((t) => !grid.hidden.includes(t.id)).length;

  const wrap = document.createElement("div");
  wrap.className = "edit-wrap";
  const hint = document.createElement("p");
  hint.className = "edit-hint";
  hint.textContent = zh
    ? "圈勾表示在主界面显示。按住右侧手柄拖动可调整宫格顺序，或把下方列表拖到宫格区置顶；点右侧的 ⓘ 可查看列表简介，红色减号可删除列表。"
    : "A tick means it shows on Home. Drag the handle to reorder the grid, or drag a list up into the grid to pin it. Tap ⓘ for list details, or the red minus to delete a list.";
  wrap.append(hint);

  /* ---- 宫格区：按宫格配置顺序列出全部预设宫格（含隐藏）与已置顶列表，可拖动排序 ---- */
  const gridSec = document.createElement("section");
  gridSec.className = "edit-sec";
  gridSec.dataset.group = "grid";
  const gridHead = editSecHead(
    "layout-grid",
    zh ? "主界面宫格" : "Home grid",
    zh ? `显示 ${visiblePresets + pinnedFolders.length} 项` : `${visiblePresets + pinnedFolders.length} shown`,
  );
  const gridRows = document.createElement("div");
  gridRows.className = "edit-rows";
  gridRows.dataset.group = "grid";

  for (const id of grid.order) {
    const tile = TILES.find((t) => t.id === id);
    if (tile) {
      const on = !grid.hidden.includes(tile.id);
      gridRows.append(
        editRow({
          kind: "preset",
          id: tile.id,
          name: tile.title,
          on,
          iconNode: presetIconBox(tile),
          onToggle: async () => {
            const cfg = await readGridConfig();
            const hidden = cfg.hidden.includes(tile.id)
              ? cfg.hidden.filter((x) => x !== tile.id)
              : [...cfg.hidden, tile.id];
            await writeGridConfig({ ...cfg, hidden });
            void drawHome();
          },
          onHandleDown: (e, row) => startEditDrag(e, row, { kind: "preset", id: tile.id }, folders),
        }),
      );
      continue;
    }
    const folder = folders.find((f) => f.id === id);
    if (!folder) continue;
    gridRows.append(
      editRow({
        kind: "folder",
        id: folder.id,
        name: folder.name,
        on: true,
        pinned: true,
        folder,
        iconNode: folderIconBox(folder),
        onToggle: () => void togglePinFromEdit(folder, true),
        onInfo: () => void openFolderInfo(folder),
        onHandleDown: (e, row) => startEditDrag(e, row, { kind: "folder", id: folder.id, folder }, folders),
      }),
    );
  }
  if (!pinnedFolders.length) {
    const slot = document.createElement("div");
    slot.className = "edit-slot-hint";
    slot.append(renderIcon("plus", 15), document.createTextNode(zh ? "把列表拖到这里，添加到宫格" : "Drag a list here to pin it"));
    gridRows.append(slot);
  }
  gridSec.append(gridHead, gridRows);

  /* ---- 我的列表区 ---- */
  const listSec = document.createElement("section");
  listSec.className = "edit-sec";
  listSec.dataset.group = "lists";
  const listHead = editSecHead("folder", zh ? "我的列表" : "My lists");
  const addBtn = document.createElement("button");
  addBtn.type = "button";
  addBtn.className = "edit-sec-add";
  addBtn.append(renderIcon("plus", 15), document.createTextNode(zh ? "添加列表" : "Add list"));
  addBtn.addEventListener("click", () => {
    addingList = true;
    void drawHome().then(() => {
      editAddInput?.focus();
    });
  });
  listHead.append(addBtn);

  const listRows = document.createElement("div");
  listRows.className = "edit-rows";
  listRows.dataset.group = "lists";
  if (addingList && editAddForm) listRows.append(editAddForm);
  for (const folder of unpinnedFolders) {
    listRows.append(
      editRow({
        kind: "folder",
        id: folder.id,
        name: folder.name,
        pinned: false,
        folder,
        iconNode: folderIconBox(folder),
        onInfo: () => void openFolderInfo(folder),
        onHandleDown: (e, row) => startEditDrag(e, row, { kind: "folder", id: folder.id, folder }, folders),
      }),
    );
  }
  if (!unpinnedFolders.length && !(addingList && editAddForm)) {
    const empty = document.createElement("div");
    empty.className = "edit-empty";
    empty.textContent = zh ? "没有更多列表" : "No more lists";
    listRows.append(empty);
  }
  listSec.append(listHead, listRows);
  wrap.append(gridSec, listSec);
  homeEditEl.replaceChildren(wrap);
}

async function togglePinFromEdit(folder: Folder, currentlyPinned: boolean): Promise<void> {
  const cfg = await readGridConfig();
  const pinned = currentlyPinned
    ? cfg.pinned.filter((id) => id !== folder.id)
    : cfg.pinned.includes(folder.id)
      ? cfg.pinned
      : [...cfg.pinned, folder.id];
  await writeGridConfig({ ...cfg, pinned });
  if (currentlyPinned) {
    void nt.ui.toast(zh ? `已把「${folder.name}」从宫格移除` : `Removed “${folder.name}” from the grid`);
  } else {
    void nt.ui.toast(zh ? `已把「${folder.name}」添加到宫格` : `Added “${folder.name}” to the grid`);
  }
  void drawHome();
}

/* ---------- 编辑模式拖动：宫格内任意格子可排序，列表可在「我的列表」与上方宫格间拖动 ---------- */

type EditEntry = { kind: "preset" | "folder"; id: string; folder?: Folder };

function editGroupRows(group: EditGroup): HTMLElement | null {
  return homeEditEl.querySelector<HTMLElement>(`.edit-rows[data-group="${group}"]`);
}

function startEditDrag(down: PointerEvent, row: HTMLElement, entry: EditEntry, folders: Folder[]): void {
  if (down.pointerType === "mouse" && down.button !== 0) return;
  down.preventDefault();
  const startX = down.clientX;
  const startY = down.clientY;
  const rect = row.getBoundingClientRect();
  const grabY = down.clientY - rect.top;
  let started = false;
  let ghost: HTMLElement | null = null;
  let marker: HTMLElement | null = null;
  let targetGroup: EditGroup | null = null;
  let targetIndex = 0;

  const cleanup = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
    ghost?.remove();
    marker?.remove();
    row.classList.remove("edit-dragging");
    for (const el of homeEditEl.querySelectorAll(".edit-rows.drop-target")) el.classList.remove("drop-target");
  };

  const start = () => {
    started = true;
    row.classList.add("edit-dragging");
    ghost = row.cloneNode(true) as HTMLElement;
    ghost.classList.add("edit-ghost");
    ghost.setAttribute("aria-hidden", "true");
    ghost.removeAttribute("data-id");
    ghost.querySelectorAll("button").forEach((b) => {
      b.tabIndex = -1;
      b.disabled = true;
    });
    ghost.style.width = `${rect.width}px`;
    ghost.style.left = `${rect.left}px`;
    ghost.style.top = `${rect.top}px`;
    document.body.append(ghost);
    marker = document.createElement("div");
    marker.className = "edit-marker";
    marker.setAttribute("aria-hidden", "true");
  };

  const computeTarget = (y: number) => {
    const gridRows = editGroupRows("grid");
    const listRows = editGroupRows("lists");
    if (!gridRows || !listRows) return;
    const listSec = listRows.closest<HTMLElement>(".edit-sec");
    const boundary = listSec ? listSec.getBoundingClientRect().top - 4 : Infinity;
    // 预设宫格只能留在宫格区里排序；列表可在宫格区与我的列表之间拖动
    const group: EditGroup = entry.kind === "preset" || y < boundary ? "grid" : "lists";
    const container = group === "grid" ? gridRows : listRows;
    const candidates = [...container.querySelectorAll<HTMLElement>(":scope > .edit-row")].filter(
      (r) => r !== row && (group === "grid" || r.dataset.kind === "folder"),
    );
    let index = candidates.length;
    for (let i = 0; i < candidates.length; i++) {
      const r = candidates[i]!.getBoundingClientRect();
      if (y < r.top + r.height / 2) {
        index = i;
        break;
      }
    }
    targetGroup = group;
    targetIndex = index;
    if (!marker) return;
    if (marker.parentElement !== container) container.append(marker);
    let markerTop: number;
    if (candidates.length) {
      if (index < candidates.length) {
        markerTop = candidates[index]!.offsetTop - 2;
      } else {
        const last = candidates[candidates.length - 1]!;
        markerTop = last.offsetTop + last.offsetHeight - 1;
      }
    } else {
      markerTop = 6;
    }
    marker.style.top = `${markerTop}px`;
    for (const el of homeEditEl.querySelectorAll(".edit-rows.drop-target")) {
      if (el !== container) el.classList.remove("drop-target");
    }
    container.classList.add("drop-target");
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return;
    if (!started) {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) < 5) return;
      start();
    }
    e.preventDefault();
    if (ghost) ghost.style.top = `${e.clientY - grabY}px`;
    computeTarget(e.clientY);
    const edge = 80;
    if (e.clientY < edge) window.scrollBy(0, -8);
    else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 8);
  };

  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== down.pointerId) return;
    const wasStarted = started;
    const group = targetGroup;
    const index = targetIndex;
    cleanup();
    if (!wasStarted || !group) return;
    void applyEditMove(entry, group, index, folders);
  };

  const onCancel = (e: PointerEvent) => {
    if (e.pointerId === down.pointerId) cleanup();
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onCancel);
}

async function applyEditMove(
  entry: EditEntry,
  to: EditGroup,
  index: number,
  folders: Folder[],
): Promise<void> {
  const cfg = await readGridConfig();
  const id = entry.id;

  // 预设宫格 / 已置顶列表在宫格内调整顺序
  if (to === "grid") {
    if (entry.kind === "preset") {
      const base = cfg.order.filter((x) => x !== id);
      const idx = Math.max(0, Math.min(index, base.length));
      const next = [...base.slice(0, idx), id, ...base.slice(idx)];
      if (next.join("|") === cfg.order.join("|")) return;
      try {
        await writeGridConfig(withGridOrder(cfg, next));
      } catch {
        void nt.ui.toast(zh ? "保存失败" : "Couldn't save");
        return;
      }
      await drawHome();
      return;
    }
    const folder = entry.folder;
    if (!folder) return;
    const wasPinned = cfg.pinned.includes(id);
    const base = cfg.order.filter((x) => x !== id);
    const idx = Math.max(0, Math.min(index, base.length));
    const nextOrder = [...base.slice(0, idx), id, ...base.slice(idx)];
    if (nextOrder.join("|") === cfg.order.join("|")) return;
    try {
      await writeGridConfig(withGridOrder(cfg, nextOrder));
    } catch {
      void nt.ui.toast(zh ? "保存失败" : "Couldn't save");
      return;
    }
    if (!wasPinned) {
      void nt.ui.toast(zh ? `已把「${folder.name}」添加到宫格` : `Added “${folder.name}” to the grid`);
    }
    await drawHome();
    return;
  }

  // 预设宫格不能拖到我的列表
  if (entry.kind !== "folder" || !entry.folder) return;
  const folder = entry.folder;
  const wasPinned = cfg.pinned.includes(id);

  // 放到「我的列表」：先按位置写回列表手动顺序，再从宫格取消置顶
  const listBase = [...folders].sort(sortFolders).filter((f) => f.id !== id && !cfg.pinned.includes(f.id));
  if (!wasPinned) {
    const curList = [...folders].sort(sortFolders).filter((f) => !cfg.pinned.includes(f.id));
    if (curList.findIndex((f) => f.id === id) === Math.max(0, Math.min(index, listBase.length))) return;
  }
  const idx = Math.max(0, Math.min(index, listBase.length));
  const prev = idx > 0 ? listBase[idx - 1]! : null;
  const next = idx < listBase.length ? listBase[idx]! : null;
  let key: string | null = null;
  try {
    key = generateNKeysBetween(prev?.sort_key ?? null, next?.sort_key ?? null, 1)[0] ?? null;
  } catch {
    key = null;
  }
  try {
    if (key) {
      await nt.apply([{ op: "folder.update", id, sort_key: key } as never]);
    } else {
      // 排序键异常：整组重新分配
      const order = [...listBase.slice(0, idx), folder, ...listBase.slice(idx)];
      const keys = generateNKeysBetween(null, null, order.length);
      await nt.apply(order.map((f, i) => ({ op: "folder.update", id: f.id, sort_key: keys[i]! }) as never));
    }
  } catch {
    void nt.ui.toast(zh ? "保存失败" : "Couldn't save");
    return;
  }
  if (wasPinned) {
    try {
      await writeGridConfig(withGridOrder(cfg, cfg.order.filter((x) => x !== id)));
    } catch {
      void nt.ui.toast(zh ? "保存失败" : "Couldn't save");
      return;
    }
    void nt.ui.toast(zh ? `已把「${folder.name}」从宫格移除` : `Removed “${folder.name}” from the grid`);
  }
  await drawHome();
}

/* ============================================================
 * 首页绘制
 * ========================================================== */

export async function drawHome(): Promise<void> {
  const [data, grid] = await Promise.all([nt.data(), readGridConfig()]);
  const { tasks, folders } = data;
  const recent = await readDeleted(new Set(tasks.map((t) => t.id)));
  if (editing) clearSearch("home");
  homeTop.hidden = editing;
  homeNormal.hidden = editing;
  homeEditEl.hidden = !editing;
  homeEditBar.hidden = !editing;
  if (editing) {
    drawEdit(grid, folders);
    setFab(null);
  } else {
    drawTiles(computeStats(tasks), folders, tasks, grid);
    drawFolders(folders, tasks, recent.length);
    setFab({
      title: zh ? "添加事项" : "Add a task",
      composer: {},
      onAdded: () => drawHome(),
    });
  }
  refreshSearch("home");
}
