import type { Task } from "@nexttodo/plugin";
import { zh, isDone, todayStr, ROOT_FOLDER_LABEL } from "./core";
import { pickFolder } from "./folder-picker";
import { cacheDeletedTask } from "./deleted-store";

/* ============================================================
 * 列表页通用批量操作（今天 / 计划 / 全部 / 各列表 / 旗标 / 紧急 / 完成）
 *  - 页面右上角「多选」进入选择态；事项行左侧换成选择圈，点整行选中 / 取消
 *  - 底部浮出批量操作条：全选 / 取消全选、已选数量、完成（全为已完成时变成恢复）、
 *    移动到列表、删除
 *  - 选择态下禁用长按 / 鼠标拖动排序；切换页面、打开搜索时自动退出
 * ========================================================== */

type BatchPage = {
  /** 页面标识："today" / "plan" / "board:<boardId>"。变化时清空选择。 */
  key: string;
  /** 本页当前展示的事项（按展示顺序，去重后保序）。 */
  tasks: Task[];
  /** 页面重绘（选中态变化后重建行）。 */
  rerender: () => void | Promise<void>;
};

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

let page: BatchPage | null = null;
let selecting = false;
const selected = new Set<string>();
let busy = false;
let suspended = false;
let dirtyAfterSuspend = false;
let inited = false;

function uniqueTasks(tasks: Task[]): Task[] {
  const out: Task[] = [];
  const seen = new Set<string>();
  for (const t of tasks) {
    if (seen.has(t.id)) continue;
    seen.add(t.id);
    out.push(t);
  }
  return out;
}

function setIcon(btn: HTMLElement, name: string): void {
  let icon = btn.querySelector("nt-icon");
  if (!icon) {
    icon = document.createElement("nt-icon");
    icon.setAttribute("size", "17");
    icon.setAttribute("aria-hidden", "true");
    btn.prepend(icon);
  }
  icon.setAttribute("name", name);
}

function selectedTasks(): Task[] {
  if (!page) return [];
  return page.tasks.filter((t) => selected.has(t.id));
}

function prune(): void {
  if (!page) {
    selected.clear();
    return;
  }
  const valid = new Set(page.tasks.map((t) => t.id));
  for (const id of [...selected]) if (!valid.has(id)) selected.delete(id);
  if (!page.tasks.length) {
    selecting = false;
    selected.clear();
  }
}

function sync(): void {
  const root = document.documentElement;
  root.classList.toggle("batch-selecting", selecting && !suspended && Boolean(page));

  /* ---- 右上角「多选 / 完成」按钮（每个页面各一个，按页面分组匹配） ---- */
  const group = page ? page.key.split(":")[0] : "";
  const canSelect = Boolean(page && page.tasks.length > 0) && !suspended;
  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-batch-toggle]")) {
    const match = Boolean(page) && btn.dataset.batchToggle === group;
    btn.hidden = !(match && canSelect);
    btn.setAttribute("aria-pressed", String(selecting));
    const label = btn.querySelector<HTMLElement>(".select-toggle-label");
    if (label) label.textContent = selecting ? (zh ? "完成" : "Done") : zh ? "多选" : "Select";
    const icon = btn.querySelector("nt-icon");
    if (icon) icon.setAttribute("name", selecting ? "check" : "circle-check");
    const aria = selecting ? (zh ? "退出多选" : "Exit selection") : zh ? "多选" : "Select tasks";
    btn.setAttribute("aria-label", aria);
    btn.title = aria;
  }

  /* ---- 底部批量操作条 ---- */
  const bar = $("#batch-bar");
  const showBar = selecting && !suspended && Boolean(page);
  bar.hidden = !showBar;
  if (!showBar || !page) return;

  const list = page.tasks;
  const sel = list.filter((t) => selected.has(t.id));
  const allOn = list.length > 0 && sel.length === list.length;
  const selectAllBtn = $<HTMLButtonElement>("#batch-select-all");
  const selectAllLabel = $("#batch-select-all-label");
  setIcon(selectAllBtn, allOn ? "x" : "check");
  selectAllLabel.textContent = allOn ? (zh ? "全不选" : "Clear") : zh ? "全选" : "Select all";

  $("#batch-count").textContent = zh ? `已选 ${sel.length} 项` : `${sel.length} selected`;

  const allDone = sel.length > 0 && sel.every(isDone);
  const doneBtn = $<HTMLButtonElement>("#batch-done");
  setIcon(doneBtn, allDone ? "rotate-ccw" : "check");
  $("#batch-done-label").textContent = allDone ? (zh ? "恢复" : "Reopen") : zh ? "完成" : "Done";
  doneBtn.setAttribute("aria-label", allDone ? (zh ? "恢复为未完成" : "Reopen tasks") : zh ? "标为完成" : "Mark as done");

  const moveBtn = $<HTMLButtonElement>("#batch-move");
  $("#batch-move-long").textContent = zh ? "移动到列表" : "Move to list";
  $("#batch-move-short").textContent = zh ? "移动" : "Move";
  moveBtn.setAttribute("aria-label", zh ? "移动到列表" : "Move to list");

  const deleteBtn = $<HTMLButtonElement>("#batch-delete");
  $("#batch-delete-label").textContent = zh ? "删除" : "Delete";
  deleteBtn.setAttribute("aria-label", zh ? "删除所选事项" : "Delete selected tasks");

  const dis = busy || sel.length === 0;
  doneBtn.disabled = dis;
  moveBtn.disabled = dis;
  deleteBtn.disabled = dis;
}

export function initBatch(): void {
  if (inited) return;
  inited = true;

  for (const btn of document.querySelectorAll<HTMLButtonElement>("[data-batch-toggle]")) {
    btn.addEventListener("click", () => {
      if (selecting) endSelect();
      else startSelect();
    });
  }

  $<HTMLButtonElement>("#batch-select-all").addEventListener("click", () => {
    if (busy || !selecting || !page) return;
    const list = page.tasks;
    const allOn = list.length > 0 && list.every((t) => selected.has(t.id));
    if (allOn) selected.clear();
    else for (const t of list) selected.add(t.id);
    sync();
    void page.rerender();
  });

  $<HTMLButtonElement>("#batch-done").addEventListener("click", () => void runComplete());
  $<HTMLButtonElement>("#batch-move").addEventListener("click", () => void runMove());
  $<HTMLButtonElement>("#batch-delete").addEventListener("click", () => void runDelete());

  sync();
}

function startSelect(): void {
  if (!page || !page.tasks.length || suspended || busy) return;
  selecting = true;
  selected.clear();
  sync();
  void page.rerender();
}

function endSelect(): void {
  if (!selecting) return;
  selecting = false;
  selected.clear();
  sync();
  if (page) void page.rerender();
}

/** 各列表页重绘时登记本页事项与重绘函数；同一页重绘保留选择，切换页面清空。 */
export function batchSetPage(next: { key: string; tasks: Task[]; rerender: () => void | Promise<void> }): void {
  if (page && page.key !== next.key) {
    selecting = false;
    selected.clear();
    busy = false;
  }
  page = { key: next.key, tasks: uniqueTasks(next.tasks), rerender: next.rerender };
  prune();
  sync();
}

/** 离开列表页（回首页 / 进最近删除 / 打开别的页面）时清空批量状态。 */
export function batchClearPage(): void {
  page = null;
  selecting = false;
  selected.clear();
  busy = false;
  suspended = false;
  dirtyAfterSuspend = false;
  sync();
}

/** 搜索结果显示时暂停列表批量操作（隐藏「多选」，进入搜索即退出选择态）。 */
export function batchSuspend(on: boolean): void {
  if (on) {
    if (selecting) {
      selecting = false;
      selected.clear();
      dirtyAfterSuspend = true;
    }
    suspended = true;
    sync();
  } else if (suspended) {
    suspended = false;
    sync();
    if (dirtyAfterSuspend) {
      dirtyAfterSuspend = false;
      if (page) void page.rerender();
    }
  }
}

/** 事项行渲染 / 点击时使用：当前是否处于列表选择态、某事项是否被选中。 */
export function batchIsSelecting(): boolean {
  return selecting && !suspended && Boolean(page);
}
export function batchIsPicked(id: string): boolean {
  return batchIsSelecting() && selected.has(id);
}

export function batchToggle(id: string): void {
  if (!selecting || busy || !page || !page.tasks.some((t) => t.id === id)) return;
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  sync();
  void page.rerender();
}

/* ---------- 批量动作 ---------- */

async function runComplete(): Promise<void> {
  if (busy || !page) return;
  const current = page;
  const tasks = selectedTasks();
  if (!tasks.length) return;
  const allDone = tasks.every(isDone);
  const targets = allDone ? tasks : tasks.filter((t) => !isDone(t));
  if (!targets.length) return;
  const n = targets.length;
  const msg = allDone
    ? zh
      ? `将选中的 ${n} 项恢复为未完成？`
      : `Reopen ${n} selected task${n > 1 ? "s" : ""}?`
    : zh
      ? `将选中的 ${n} 项标为完成？`
      : `Mark ${n} selected task${n > 1 ? "s" : ""} as done?`;
  let ok = false;
  try {
    ok = await nt.ui.confirm(msg);
  } catch {
    return;
  }
  if (!ok) return;
  busy = true;
  sync();
  const today = todayStr();
  try {
    await nt.apply(
      targets.map((t) =>
        allDone
          ? ({ op: "task.update", id: t.id, done: false } as never)
          : ({ op: "task.update", id: t.id, done: true, today } as never),
      ),
    );
  } catch {
    busy = false;
    sync();
    void nt.ui.toast(zh ? "操作失败，请重试" : "Could not do that");
    return;
  }
  busy = false;
  selecting = false;
  selected.clear();
  sync();
  void nt.ui.toast(
    allDone
      ? zh
        ? `已恢复 ${n} 项`
        : `Reopened ${n} task${n > 1 ? "s" : ""}`
      : zh
        ? `已完成 ${n} 项`
        : `Completed ${n} task${n > 1 ? "s" : ""}`,
  );
  await current.rerender();
}

async function runMove(): Promise<void> {
  if (busy || !page) return;
  const current = page;
  const tasks = selectedTasks();
  if (!tasks.length) return;
  let picked: { folderId: string } | null = null;
  try {
    picked = await pickFolder("");
  } catch {
    picked = null;
  }
  if (!picked) return;
  const target = picked.folderId || null;
  const going = tasks.filter((t) => t.folder_id !== target);
  if (!going.length) {
    selecting = false;
    selected.clear();
    sync();
    await current.rerender();
    return;
  }
  busy = true;
  sync();
  try {
    await nt.apply(going.map((t) => ({ op: "task.update", id: t.id, folder_id: target })) as never);
  } catch {
    busy = false;
    sync();
    void nt.ui.toast(zh ? "移动失败" : "Couldn't move");
    return;
  }
  busy = false;
  let name = ROOT_FOLDER_LABEL;
  if (target) {
    try {
      const data = await nt.data();
      name = data.folders.find((f) => f.id === target)?.name ?? (zh ? "列表" : "list");
    } catch {
      name = zh ? "列表" : "list";
    }
  }
  selecting = false;
  selected.clear();
  sync();
  void nt.ui.toast(
    zh
      ? `已将 ${going.length} 项移到「${name}」`
      : `Moved ${going.length} task${going.length > 1 ? "s" : ""} to “${name}”`,
  );
  await current.rerender();
}

async function runDelete(): Promise<void> {
  if (busy || !page) return;
  const current = page;
  const tasks = selectedTasks();
  if (!tasks.length) return;
  const n = tasks.length;
  const msg = zh
    ? `删除选中的 ${n} 项？删除后可在「最近删除」里恢复。`
    : `Delete ${n} selected task${n > 1 ? "s" : ""}? You can restore them from Recently Deleted.`;
  let ok = false;
  try {
    ok = await nt.ui.confirm(msg);
  } catch {
    return;
  }
  if (!ok) return;
  busy = true;
  sync();
  try {
    await nt.apply(tasks.map((t) => ({ op: "task.delete", id: t.id }) as never));
    // 插件的删除不会触发应用面向插件的 `task.deleted` 事件；主动把删除前的快照记进「最近删除」
    for (const t of tasks) await cacheDeletedTask(t);
  } catch {
    busy = false;
    sync();
    void nt.ui.toast(zh ? "删除失败" : "Couldn't delete");
    return;
  }
  busy = false;
  selecting = false;
  selected.clear();
  sync();
  void nt.ui.toast(zh ? `已删除 ${n} 项，可在「最近删除」里恢复` : `Deleted ${n} task${n > 1 ? "s" : ""} — restore them from Recently Deleted`);
  await current.rerender();
}
