import type { Folder } from "@nexttodo/plugin";
import { zh, ROOT_FOLDER_LABEL } from "./core";
import { renderIcon } from "./icons";
import { actions } from "./actions";
import { pickFolder } from "./folder-picker";
import {
  readDeleted,
  clearDeletedWithConfirm,
  removeDeleted,
  restoreDeletedEntries,
  entryKey,
  KEEP_DAYS,
  type DeletedEntry,
} from "./deleted-store";

/* ============================================================
 * 「最近删除」页
 *  - 顶端说明 30 天保留规则与操作方式
 *  - 点事项：确认后恢复到原列表（原列表已删则回根目录）
 *  - 多选：全选 / 取消全选，批量「移动到列表」或「删除」（从缓存永久移除）
 *  - 清空：一次清空全部
 * ========================================================== */

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

const titleEl = $<HTMLElement>("#trash-title");
const noteEl = $<HTMLElement>("#trash-note-text");
const selectToggle = $<HTMLButtonElement>("#trash-select-toggle");
const selectToggleLabel = $<HTMLElement>("#trash-select-label");
const clearBtn = $<HTMLButtonElement>("#trash-clear");
const clearLabel = $<HTMLElement>("#trash-clear-label");
const bodyEl = $<HTMLElement>("#trash-body");
const barEl = $<HTMLElement>("#trash-bar");
const selectAllBtn = $<HTMLButtonElement>("#trash-select-all");
const selectAllLabel = $<HTMLElement>("#trash-select-all-label");
const selectedCountEl = $<HTMLElement>("#trash-selected-count");
const moveBtn = $<HTMLButtonElement>("#trash-move");
const moveLabel = $<HTMLElement>("#trash-move-label");
const deleteBtn = $<HTMLButtonElement>("#trash-delete");
const deleteLabel = $<HTMLElement>("#trash-delete-label");

let selecting = false;
const selected = new Set<string>();
let entries: DeletedEntry[] = [];
let folders: Folder[] = [];
let busy = false;
let inited = false;

function setBtnIcon(btn: HTMLElement, name: string, size = 18): void {
  const old = btn.querySelector("nt-icon, svg");
  const ico = renderIcon(name, size);
  if (old) old.replaceWith(ico);
  else btn.prepend(ico);
}

export function initTrash(): void {
  if (inited) return;
  inited = true;

  titleEl.textContent = zh ? "最近删除" : "Recently Deleted";
  noteEl.textContent = zh
    ? `这里缓存最近 ${KEEP_DAYS} 天内删除的事项，到期后自动清除。点事项可确认恢复；多选后可以永久删除，或移动到某个清单列表。`
    : `Tasks deleted in the last ${KEEP_DAYS} days are kept here and cleared automatically when that time is up. Tap a task to restore it after confirming; select several to delete them for good or move them to another list.`;
  selectToggleLabel.textContent = zh ? "多选" : "Select";
  clearLabel.textContent = zh ? "清空" : "Clear";
  selectAllLabel.textContent = zh ? "全选" : "Select all";
  moveLabel.textContent = zh ? "移动到列表" : "Move to list";
  deleteLabel.textContent = zh ? "删除" : "Delete";
  selectedCountEl.textContent = zh ? "已选 0 项" : "0 selected";

  selectToggle.addEventListener("click", () => {
    if (!entries.length || busy) return;
    selecting = !selecting;
    if (!selecting) selected.clear();
    renderTrash();
  });

  clearBtn.addEventListener("click", async () => {
    if (busy || !entries.length) return;
    const ok = await clearDeletedWithConfirm();
    if (!ok) return;
    selecting = false;
    selected.clear();
    actions.home();
  });

  selectAllBtn.addEventListener("click", () => {
    if (busy || !entries.length) return;
    if (selected.size === entries.length) selected.clear();
    else for (const e of entries) selected.add(entryKey(e));
    renderTrash();
  });

  moveBtn.addEventListener("click", () => void moveSelected());
  deleteBtn.addEventListener("click", () => void deleteSelected());
}

export async function drawTrash(): Promise<void> {
  const data = await nt.data();
  folders = data.folders;
  entries = await readDeleted(new Set(data.tasks.map((t) => t.id)));
  const valid = new Set(entries.map(entryKey));
  for (const k of [...selected]) if (!valid.has(k)) selected.delete(k);
  if (!entries.length) {
    selecting = false;
    selected.clear();
  }
  renderTrash();
}

function folderNameOf(entry: DeletedEntry, foldersNow: Folder[]): { name: string; missing: boolean } {
  const fid = entry.task.folder_id;
  if (!fid) return { name: ROOT_FOLDER_LABEL, missing: false };
  const f = foldersNow.find((x) => x.id === fid);
  return f ? { name: f.name, missing: false } : { name: zh ? "原列表已删除" : "Deleted list", missing: true };
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatWhen(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const sameDay = d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yest = d.getFullYear() === y.getFullYear() && d.getMonth() === y.getMonth() && d.getDate() === y.getDate();
  if (zh) {
    if (sameDay) return `今天 ${time}`;
    if (yest) return `昨天 ${time}`;
    const md = `${d.getMonth() + 1}月${d.getDate()}日`;
    return d.getFullYear() === now.getFullYear() ? `${md} ${time}` : `${d.getFullYear()}年${md} ${time}`;
  }
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (sameDay) return `Today ${time}`;
  if (yest) return `Yesterday ${time}`;
  const md = `${months[d.getMonth()]} ${d.getDate()}`;
  return d.getFullYear() === now.getFullYear() ? `${md}, ${time}` : `${md}, ${d.getFullYear()} ${time}`;
}

function trashRow(entry: DeletedEntry): HTMLElement {
  const key = entryKey(entry);
  const on = selected.has(key);
  const row = document.createElement("button");
  row.type = "button";
  row.className = "trash-row" + (selecting ? " selecting" : "") + (on ? " selected" : "");
  row.dataset.key = key;
  row.dataset.taskId = entry.task.id;
  if (selecting) row.setAttribute("aria-pressed", String(on));

  const lead = document.createElement("span");
  lead.className = "trash-lead";
  if (selecting) {
    const ring = document.createElement("span");
    ring.className = "trash-ring" + (on ? " on" : "");
    ring.setAttribute("aria-hidden", "true");
    if (on) ring.append(renderIcon("check", 14));
    lead.append(ring);
  } else {
    const ico = document.createElement("span");
    ico.className = "trash-item-ico";
    ico.setAttribute("aria-hidden", "true");
    ico.append(renderIcon("trash-2", 17));
    lead.append(ico);
  }

  const main = document.createElement("span");
  main.className = "trash-main";
  const title = document.createElement("span");
  title.className = "trash-title";
  title.textContent = entry.task.title || (zh ? "（无标题）" : "(Untitled)");

  const meta = document.createElement("span");
  meta.className = "trash-meta";
  const folderInfo = folderNameOf(entry, folders);
  const folderSpan = document.createElement("span");
  folderSpan.className = "trash-meta-item";
  folderSpan.append(renderIcon("folder", 13), document.createTextNode(folderInfo.name));
  const whenSpan = document.createElement("span");
  whenSpan.className = "trash-meta-item";
  whenSpan.append(renderIcon("clock", 13), document.createTextNode(zh ? `删除于 ${formatWhen(entry.deletedAt)}` : `Deleted ${formatWhen(entry.deletedAt)}`));
  meta.append(folderSpan, whenSpan);
  main.append(title, meta);

  const tail = document.createElement("span");
  tail.className = "trash-tail";
  if (!selecting) {
    const hint = document.createElement("span");
    hint.className = "trash-restore-hint";
    hint.append(renderIcon("rotate-ccw", 15), document.createTextNode(zh ? "恢复" : "Restore"));
    tail.append(hint);
  }

  row.append(lead, main, tail);
  row.addEventListener("click", () => {
    if (busy) return;
    if (selecting) {
      if (selected.has(key)) selected.delete(key);
      else selected.add(key);
      renderTrash();
    } else {
      void promptRestore(entry);
    }
  });
  return row;
}

function renderTrash(): void {
  const has = entries.length > 0;
  selectToggle.hidden = !has;
  clearBtn.hidden = !has || selecting;
  setBtnIcon(selectToggle, selecting ? "check" : "circle-check", 18);
  selectToggleLabel.textContent = selecting ? (zh ? "完成" : "Done") : zh ? "多选" : "Select";
  barEl.hidden = !(has && selecting);

  if (!has) {
    const empty = document.createElement("div");
    empty.className = "trash-empty";
    const ico = document.createElement("span");
    ico.className = "trash-empty-ico";
    ico.append(renderIcon("trash-2", 28));
    const text = document.createElement("p");
    text.textContent = zh ? "没有最近删除的事项" : "No recently deleted tasks";
    const back = document.createElement("button");
    back.type = "button";
    back.className = "dlg-btn ghost";
    back.append(renderIcon("chevron-left", 17), document.createTextNode(zh ? "返回首页" : "Back to Home"));
    back.addEventListener("click", () => actions.home());
    empty.append(ico, text, back);
    bodyEl.replaceChildren(empty);
    return;
  }

  const card = document.createElement("div");
  card.className = "trash-card";
  for (const entry of entries) card.append(trashRow(entry));
  bodyEl.replaceChildren(card);

  const allOn = selected.size === entries.length;
  setBtnIcon(selectAllBtn, allOn ? "x" : "check", 17);
  selectAllLabel.textContent = allOn ? (zh ? "取消全选" : "Clear") : zh ? "全选" : "Select all";
  selectedCountEl.textContent = zh ? `已选 ${selected.size} 项` : `${selected.size} selected`;
  moveBtn.disabled = busy || selected.size === 0;
  deleteBtn.disabled = busy || selected.size === 0;
}

async function afterChange(): Promise<void> {
  const data = await nt.data();
  folders = data.folders;
  entries = await readDeleted(new Set(data.tasks.map((t) => t.id)));
  if (!entries.length) {
    selecting = false;
    selected.clear();
    actions.home();
    return;
  }
  renderTrash();
}

async function promptRestore(entry: DeletedEntry): Promise<void> {
  if (busy) return;
  const title = entry.task.title || (zh ? "（无标题）" : "(Untitled)");
  const info = folderNameOf(entry, folders);
  const dest = info.missing
    ? zh
      ? "根目录（原列表已删除）"
      : "Top level (the original list was deleted)"
    : zh
      ? `「${info.name}」`
      : `“${info.name}”`;
  const msg = zh ? `恢复「${title}」到${dest}？` : `Restore “${title}” to ${dest}?`;
  let ok = false;
  try {
    ok = await nt.ui.confirm(msg);
  } catch {
    return;
  }
  if (!ok) return;
  busy = true;
  try {
    await restoreDeletedEntries([entry], undefined);
  } catch {
    busy = false;
    void nt.ui.toast(zh ? "恢复失败" : "Couldn't restore");
    return;
  }
  busy = false;
  void nt.ui.toast(zh ? `已恢复「${title}」` : `Restored “${title}”`);
  await afterChange();
}

async function deleteSelected(): Promise<void> {
  if (busy) return;
  const keys = [...selected];
  if (!keys.length) return;
  const msg = zh
    ? `彻底删除选中的 ${keys.length} 项？删除后无法恢复。`
    : `Permanently delete ${keys.length} selected item${keys.length > 1 ? "s" : ""}? This can't be undone.`;
  let ok = false;
  try {
    ok = await nt.ui.confirm(msg);
  } catch {
    return;
  }
  if (!ok) return;
  busy = true;
  try {
    await removeDeleted(keys);
  } catch {
    busy = false;
    void nt.ui.toast(zh ? "删除失败" : "Couldn't delete");
    return;
  }
  busy = false;
  selected.clear();
  void nt.ui.toast(zh ? `已彻底删除 ${keys.length} 项` : `Deleted ${keys.length}`);
  await afterChange();
}

async function moveSelected(): Promise<void> {
  if (busy) return;
  const keys = [...selected];
  if (!keys.length) return;
  const targets = entries.filter((e) => keys.includes(entryKey(e)));
  if (!targets.length) return;
  let picked: { folderId: string } | null = null;
  try {
    picked = await pickFolder("");
  } catch {
    picked = null;
  }
  if (!picked) return;
  const targetId = picked.folderId || null;
  busy = true;
  renderTrash();
  try {
    await restoreDeletedEntries(targets, targetId);
  } catch {
    busy = false;
    void nt.ui.toast(zh ? "移动失败" : "Couldn't move");
    renderTrash();
    return;
  }
  busy = false;
  const data = await nt.data();
  folders = data.folders;
  const targetName = targetId ? folders.find((f) => f.id === targetId)?.name ?? (zh ? "列表" : "list") : ROOT_FOLDER_LABEL;
  void nt.ui.toast(
    zh ? `已把 ${targets.length} 项移到「${targetName}」` : `Moved ${targets.length} item${targets.length > 1 ? "s" : ""} to “${targetName}”`,
  );
  selected.clear();
  await afterChange();
}
