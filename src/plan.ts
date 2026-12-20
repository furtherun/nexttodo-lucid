import type { Task } from "@nexttodo/plugin";
import {
  zh,
  isOpen,
  overdueTasks,
  dateStr,
  todayStr,
  addDays,
  dayInMonth,
  cmpStr,
  readMonthDay,
  readShowExisting,
  type MonthDay,
} from "./core";
import { beginRender, isEditing, makeComposer, restoreComposerFocus } from "./composer";
import { batchSetPage } from "./batch";
import { taskCard, overdueSection } from "./task-row";
import { refreshSearch } from "./search";

const planGroupsEl = document.querySelector<HTMLElement>("#plan-groups")!;

type PlanItem = {
  key: string;
  label: string;
  date?: string;
  year?: number;
  month?: number;
  kind: "day" | "month" | "other";
};

/** 未来近一年：今天 / 明天 / 后天 / 近几天 / 当月其他时间 / 未来 12 个月。 */
function buildPlanItems(): PlanItem[] {
  const now = new Date();
  const items: PlanItem[] = [];
  const rel: [string, number][] = [
    [zh ? "今天" : "Today", 0],
    [zh ? "明天" : "Tomorrow", 1],
    [zh ? "后天" : "Day after", 2],
  ];
  for (const [lab, off] of rel) {
    items.push({ key: `d${off}`, label: lab, date: dateStr(addDays(now, off)), kind: "day" });
  }
  for (let off = 3; off <= 6; off++) {
    const d = addDays(now, off);
    const wd = zh ? "周" + "日一二三四五六"[d.getDay()] : d.toLocaleDateString("en", { weekday: "short" });
    const lab = zh ? `${d.getMonth() + 1}月${d.getDate()}日 ${wd}` : `${d.getMonth() + 1}/${d.getDate()} ${wd}`;
    items.push({ key: `d${off}`, label: lab, date: dateStr(d), kind: "day" });
  }
  // “本月其他时间”：接在上一个列表（今天+6 天）之后，默认落在今天+7 天；
  // 若今天+7 已跨到下个月，本月就没有“其他时间”可排，不再显示这一组。
  const afterNear = addDays(now, 7);
  const otherDate =
    afterNear.getFullYear() === now.getFullYear() && afterNear.getMonth() === now.getMonth()
      ? dateStr(afterNear)
      : null;
  if (otherDate) {
    items.push({
      key: `m-current-${now.getFullYear()}-${now.getMonth()}`,
      label: zh ? `${now.getMonth() + 1}月其他时间` : `Rest of ${now.toLocaleDateString("en", { month: "long" })}`,
      date: otherDate,
      year: now.getFullYear(),
      month: now.getMonth(),
      kind: "other",
    });
  }
  for (let i = 1; i <= 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    const lab = zh ? `${d.getFullYear()} 年${d.getMonth() + 1}月` : d.toLocaleDateString("en", { year: "numeric", month: "long" });
    items.push({ key: `m-${d.getFullYear()}-${d.getMonth()}`, label: lab, year: d.getFullYear(), month: d.getMonth(), kind: "month" });
  }
  return items;
}

function itemDate(item: PlanItem, cfg: MonthDay): string {
  if ((item.kind === "day" || item.kind === "other") && item.date) return item.date;
  const y = item.year ?? new Date().getFullYear();
  const m = item.month ?? new Date().getMonth();
  return dateStr(new Date(y, m, dayInMonth(y, m, cfg)));
}

/**
 * 计划页：顶部已逾期（如有）；之后每组直接列事项。
 * 有内容的是卡片（标题正常+数量+添加事项），空组只留灰色标题，点标题直接进入编辑区。
 * 计划里添加的事项默认不带时间，编辑区的时钟仍可设置时间。
 */
export function renderPlan(cfg: MonthDay, tasks: Task[], showExisting: boolean): void {
  beginRender();
  const items = buildPlanItems();
  const today = todayStr();
  const monthPrefix = today.slice(0, 7);
  const nearDates = new Set(items.flatMap((i) => (i.kind === "day" && i.date ? [i.date] : [])));
  const onChange = () => drawPlan();

  const nodes: HTMLElement[] = [];
  const selectable: Task[] = [];
  const seen = new Set<string>();
  const addSelectable = (list: Task[]) => {
    for (const t of list) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      selectable.push(t);
    }
  };
  const overdueList = overdueTasks(tasks, today);
  const overdue = overdueSection(overdueList, { onChange });
  if (overdue) {
    nodes.push(overdue);
    addSelectable(overdueList);
  }

  for (const item of items) {
    const key = `plan:${item.key}`;
    const date = itemDate(item, cfg);
    // “本月其他时间”汇总本月里没被今天～近几天单列的那些日期；其余分组只看各自日期
    let dayTasks: Task[];
    if (item.kind === "other") {
      dayTasks = tasks
        .filter(
          (t) =>
            isOpen(t) &&
            t.due?.date &&
            t.due.date >= today &&
            t.due.date.startsWith(monthPrefix) &&
            !nearDates.has(t.due.date),
        )
        .sort(
          (a, b) =>
            cmpStr(a.due?.date ?? "", b.due?.date ?? "") ||
            (a.due?.time ?? "").localeCompare(b.due?.time ?? "") ||
            cmpStr(a.sort_key ?? "", b.sort_key ?? ""),
        );
    } else {
      dayTasks =
        date < today
          ? []
          : tasks
              .filter((t) => isOpen(t) && t.due?.date === date)
              .sort(
                (a, b) =>
                  (a.due?.time ?? "").localeCompare(b.due?.time ?? "") ||
                  cmpStr(a.sort_key ?? "", b.sort_key ?? ""),
              );
    }
    const hasContent = showExisting && dayTasks.length > 0;
    const editing = isEditing(key);
    const isToday = date === today;

    const section = document.createElement("section");
    section.className = `plan-item ${hasContent ? "has" : "empty"}${editing ? " editing" : ""}`;
    section.dataset.kind = item.kind;
    section.dataset.planKey = item.key;

    const head = document.createElement("button");
    head.type = "button";
    head.className = "plan-head";
    head.setAttribute("aria-expanded", String(editing));
    const lab = document.createElement("span");
    lab.className = "plan-label";
    lab.textContent = item.label;
    head.append(lab);
    if (isToday && item.key !== "d0") {
      const badge = document.createElement("span");
      badge.className = "plan-today";
      badge.textContent = zh ? "今天" : "Today";
      head.append(badge);
    }
    if (hasContent) {
      const dot = document.createElement("span");
      dot.className = "plan-dot";
      dot.textContent = String(dayTasks.length);
      head.append(dot);
    }

    const body = document.createElement("div");
    body.className = "plan-body";
    if (hasContent) {
      body.append(taskCard(dayTasks, { onChange }));
      addSelectable(dayTasks);
    }

    const addRow = document.createElement("button");
    addRow.type = "button";
    addRow.className = "add-row";
    const addCircle = document.createElement("span");
    addCircle.className = "add-circle";
    addRow.append(addCircle);
    const addText = document.createElement("span");
    addText.textContent = zh ? "添加事项" : "Add a task";
    addRow.append(addText);
    if (hasContent) body.append(addRow);

    const comp = makeComposer({
      key,
      date,
      // 计划按日期规划：默认不带时间，保留时钟芯片，可按需设置
      time: undefined,
      editing,
      onAdded: () => drawPlan(),
    });
    const wrap = document.createElement("div");
    wrap.className = "composer-wrap";
    wrap.append(comp.node);
    body.append(wrap);

    addRow.addEventListener("click", () => comp.focus());
    head.addEventListener("click", () => comp.focus());
    section.append(head, body);
    nodes.push(section);
  }

  planGroupsEl.replaceChildren(...nodes);
  batchSetPage({ key: "plan", tasks: selectable, rerender: () => drawPlan() });
  restoreComposerFocus();
}

export async function drawPlan(): Promise<void> {
  const [cfg, showExisting, data] = await Promise.all([readMonthDay(), readShowExisting(), nt.data()]);
  renderPlan(cfg, data.tasks, showExisting);
  refreshSearch("plan");
}

export const planTitle = zh ? "计划" : "Planned";
