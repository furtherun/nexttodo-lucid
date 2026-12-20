import type { Task } from "@nexttodo/plugin";
import { makeDragSort } from "./drag";
import { zh, iconEl, isDone, hasReminder, isOverdue, shortDate, todayStr } from "./core";
import { batchIsSelecting, batchIsPicked, batchToggle } from "./batch";

/* ============================================================
 * 事项行：只保留轻量的列表展示与原生入口，改期 / 移动 / 删除等一律走应用自己的“事项详情”：
 *  - 左侧圆圈直接勾选完成 / 恢复（写回应用本身）
 *  - 点标题用 nt.ui.open 打开应用原生的“事项详情”（可改标题、描述、日期、重复、标签、删除等）
 *  - 可排序的列表里长按（鼠标直接拖）上下拖动排序，写入 sort_key（应用的手动顺序）
 *  - 不再自绘左右滑的操作按钮：那是应用原生列表的能力，插件侧不重复画在行里
 * ========================================================== */

export type TaskRowCtx = {
  /** 事项变更（完成、排序）后重绘当前页面。 */
  onChange: () => void | Promise<void>;
  /** 在标题下方显示所属文件夹名（搜索等已分组时可省）。 */
  folderName?: string;
  /** 每个事项各自的位置（完成页按日期分组后混有多个列表时用）。 */
  folderNameOf?: (t: Task) => string | undefined;
};

const plainTitle = (t: Task) => t.title;

function dueText(t: Task): { text: string; overdue: boolean } {
  const due = t.due;
  if (!due) return { text: "", overdue: false };
  // 截止日期早于今天，或今天已过所设时刻，都算逾期
  const overdue = isOverdue(t);
  const when = shortDate(due.date);
  return { text: due.time ? `${when} ${due.time}` : when, overdue };
}

async function toastError(): Promise<void> {
  try {
    await nt.ui.toast(zh ? "操作失败，请重试" : "Could not do that");
  } catch {
    /* ignore */
  }
}

async function setDone(t: Task, done: boolean, ctx: TaskRowCtx): Promise<void> {
  try {
    const op: Record<string, unknown> = { op: "task.update", id: t.id, done };
    if (done) op.today = todayStr();
    await nt.apply([op as never]);
  } catch {
    await toastError();
    return;
  }
  await ctx.onChange();
}

/* ===== 一行 ===== */

export function taskRow(t: Task, ctx: TaskRowCtx): HTMLElement {
  const done = isDone(t);
  const selecting = batchIsSelecting();
  const picked = selecting && batchIsPicked(t.id);
  const row = document.createElement("div");
  row.className =
    "task-row" + (done ? " is-done" : "") + (selecting ? " selecting" : "") + (picked ? " selected" : "");
  row.dataset.id = t.id;
  row.dataset.sortKey = t.sort_key ?? "";

  /* ---- 前景：勾选 + 标题/日期 ---- */
  const front = document.createElement("div");
  front.className = "row-front";

  const check = document.createElement("button");
  check.type = "button";
  check.className = "row-check" + (selecting ? (picked ? " selected" : "") : done ? " done" : "");
  check.setAttribute("role", "checkbox");
  check.setAttribute("aria-checked", String(selecting ? picked : done));
  check.setAttribute(
    "aria-label",
    selecting
      ? picked
        ? zh
          ? "取消选择"
          : "Deselect"
        : zh
          ? "选择事项"
          : "Select task"
      : done
        ? zh
          ? "恢复为未完成"
          : "Mark as not done"
        : zh
          ? "标记完成"
          : "Mark as done",
  );
  check.append(iconEl(selecting ? (picked ? "circle-check" : "circle") : done ? "circle-check" : "circle", 22));
  check.addEventListener("click", (e) => {
    e.stopPropagation();
    if (batchIsSelecting()) {
      batchToggle(t.id);
      return;
    }
    void setDone(t, !done, ctx);
  });

  const body = document.createElement("div");
  body.className = "row-body";
  body.setAttribute("role", "button");
  body.tabIndex = 0;
  body.setAttribute("aria-label", t.title);

  const title = document.createElement("div");
  title.className = "row-title";
  title.textContent = plainTitle(t);
  body.append(title);

  const meta = document.createElement("div");
  meta.className = "row-meta";

  const due = dueText(t);
  if (due.text) {
    const d = document.createElement("span");
    d.className = "row-due" + (due.overdue ? " overdue" : "");
    d.textContent = due.text;
    meta.append(d);
  }
  if (hasReminder(t)) {
    const r = document.createElement("span");
    r.className = "row-ico";
    r.title = zh ? "已设提醒" : "Has a reminder";
    r.append(iconEl("timer", 13));
    meta.append(r);
  }
  if (t.due?.repeat) {
    const r = document.createElement("span");
    r.className = "row-ico";
    r.title = zh ? "重复" : "Repeats";
    r.append(iconEl("refresh-cw", 13));
    meta.append(r);
  }
  const folderName = ctx.folderNameOf ? ctx.folderNameOf(t) : ctx.folderName;
  if (folderName) {
    const f = document.createElement("span");
    f.className = "row-folder";
    f.textContent = folderName;
    meta.append(f);
  }
  const tags = Array.isArray(t.tags) ? t.tags : [];
  for (const tag of tags) {
    const tg = document.createElement("span");
    tg.className = "row-tag";
    tg.textContent = `#${tag}`;
    meta.append(tg);
  }
  if (meta.childElementCount) body.append(meta);

  front.append(check, body);
  row.append(front);

  /* ---- 交互：点击打开原生详情、长按拖动排序；多选态下点整行切换选中 ---- */

  row.addEventListener("click", () => {
    if (batchIsSelecting()) batchToggle(t.id);
  });
  body.addEventListener("click", () => {
    if (batchIsSelecting()) return;
    void nt.ui.open(t.id);
  });
  body.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (batchIsSelecting()) batchToggle(t.id);
      else void nt.ui.open(t.id);
    }
  });

  /* ---- 长按 / 鼠标拖动排序（可排序列表，选择态下禁用） ---- */
  const isSortable = () => !batchIsSelecting() && Boolean(front.closest(".task-list[data-sortable]"));
  makeDragSort({
    row,
    handle: front,
    rowSel: ".task-row",
    dragClass: "dragging",
    sortable: isSortable,
    ignoreSel: ".row-check",
    apply: async (changes) => {
      await nt.apply(changes.map((c) => ({ op: "task.update", id: c.id, sort_key: c.sortKey })) as never);
    },
    onChanged: ctx.onChange,
  });

  return row;
}

/** 已逾期板块：今天 / 计划页顶部，有已逾期事项时才出现。右上角可一键全部改到今天。 */
export function overdueSection(tasks: Task[], ctx: TaskRowCtx): HTMLElement | null {
  if (!tasks.length) return null;
  const sec = document.createElement("section");
  sec.className = "acc has overdue-block";
  const head = document.createElement("div");
  head.className = "acc-head overdue-head";
  const title = document.createElement("span");
  title.className = "acc-title";
  title.textContent = zh ? "已逾期" : "Overdue";
  const cnt = document.createElement("span");
  cnt.className = "acc-count overdue-count";
  cnt.textContent = String(tasks.length);
  const moveAll = document.createElement("button");
  moveAll.type = "button";
  moveAll.className = "overdue-move";
  moveAll.textContent = zh ? "全部改到今天" : "Move all to today";
  moveAll.addEventListener("click", async () => {
    if (moveAll.disabled) return;
    moveAll.disabled = true;
    const today = todayStr();
    const ops = tasks.map(
      (t) => ({ op: "task.update", id: t.id, due: { ...(t.due ?? {}), date: today } }) as never,
    );
    try {
      await nt.apply(ops);
      void nt.ui.toast(zh ? `已将 ${tasks.length} 项改到今天` : `Moved ${tasks.length} to today`);
    } catch {
      await toastError();
    }
    await ctx.onChange();
  });
  head.append(title, cnt, moveAll);
  const body = document.createElement("div");
  body.className = "acc-body";
  body.append(taskCard(tasks, ctx));
  sec.append(head, body);
  return sec;
}

/** 一卡片的事项列表；sortable 时支持长按拖动排序。 */
export function taskCard(
  tasks: Task[],
  ctx: TaskRowCtx,
  opts: { sortable?: boolean; className?: string } = {},
): HTMLElement {
  const card = document.createElement("div");
  card.className = "task-card" + (opts.className ? " " + opts.className : "");
  const list = document.createElement("div");
  list.className = "task-list";
  if (opts.sortable) list.dataset.sortable = "1";
  for (const t of tasks) list.append(taskRow(t, ctx));
  card.append(list);
  return card;
}
