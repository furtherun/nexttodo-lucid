import type { Task } from "@nexttodo/plugin";
import {
  zh,
  SLOTS,
  slotLabel,
  timeOf,
  isOpen,
  slotOf,
  overdueTasks,
  cmpStr,
  todayStr,
  readSlots,
  readShowExisting,
  type Slot,
} from "./core";
import { beginRender, isEditing, makeComposer, restoreComposerFocus } from "./composer";
import { batchSetPage } from "./batch";
import { taskCard, overdueSection } from "./task-row";
import { setFab } from "./quick-add";
import { refreshSearch } from "./search";

const todaySlotsEl = document.querySelector<HTMLElement>("#today-slots")!;

/**
 * 今天页：已逾期（如有）→ 无时间（如有，单独成块放在上午上面）→ 上午 / 下午 / 今晚三段。
 * 空时段只留灰色标题（不占一行空输入），点标题才展开编辑区；有时间的按时间先后排。
 */
export function renderToday(slots: Record<Slot, string>, tasks: Task[], showExisting: boolean): void {
  beginRender();
  const today = todayStr();
  const mine = tasks.filter((t) => isOpen(t) && t.due?.date === today);
  const onChange = () => drawToday();
  const selectable: Task[] = [];
  const seen = new Set<string>();
  const addSelectable = (list: Task[]) => {
    for (const t of list) {
      if (seen.has(t.id)) continue;
      seen.add(t.id);
      selectable.push(t);
    }
  };

  const nodes: HTMLElement[] = [];
  const overdueList = overdueTasks(tasks, today);
  const overdue = overdueSection(overdueList, { onChange });
  if (overdue) {
    nodes.push(overdue);
    addSelectable(overdueList);
  }

  // 今天没有时间的事项：不放进上午，单独摘成一块排在上午前面（只放列表，不加标题）
  const untimed = mine
    .filter((t) => !(t.due?.time ?? ""))
    .sort((a, b) => cmpStr(a.sort_key ?? "", b.sort_key ?? ""));
  if (showExisting && untimed.length) {
    const sec = document.createElement("section");
    sec.className = "acc has untimed-block";
    const body = document.createElement("div");
    body.className = "acc-body untimed-body";
    body.append(taskCard(untimed, { onChange }));
    sec.append(body);
    nodes.push(sec);
    addSelectable(untimed);
  }

  for (const slot of SLOTS) {
    const key = `slot:${slot}`;
    // 只放设了时间的事项；没有时间的已在上面单独成块
    const inSlot = mine
      .filter((t) => {
        const time = t.due?.time ?? "";
        return time !== "" && slotOf(time) === slot;
      })
      .sort(
        (a, b) =>
          (a.due?.time ?? "").localeCompare(b.due?.time ?? "") ||
          cmpStr(a.sort_key ?? "", b.sort_key ?? ""),
      );
    const hasContent = showExisting && inSlot.length > 0;
    const editing = isEditing(key);

    const section = document.createElement("section");
    section.className = `acc ${hasContent ? "has" : "empty"}${editing ? " editing" : ""}`;
    section.dataset.slot = slot;

    const head = document.createElement("button");
    head.type = "button";
    head.className = "acc-head";
    head.setAttribute("aria-expanded", String(editing));
    const title = document.createElement("span");
    title.className = "acc-title";
    title.textContent = slotLabel[slot];
    head.append(title);
    if (hasContent) {
      const cnt = document.createElement("span");
      cnt.className = "acc-count";
      cnt.textContent = String(inSlot.length);
      head.append(cnt);
    }
    // 不在时段标题右侧显示默认添加时间：实际事项的时间可能不同，容易误解

    const body = document.createElement("div");
    body.className = "acc-body";
    if (hasContent) {
      body.append(taskCard(inSlot, { onChange }));
      addSelectable(inSlot);
    }

    const comp = makeComposer({
      key,
      date: today,
      time: timeOf(slots, slot),
      editing,
      // 虚圈后面留白：不写「添加事项」，和上面已有事项的实圈对齐
      placeholder: "",
      onAdded: () => drawToday(),
    });
    const wrap = document.createElement("div");
    wrap.className = "composer-wrap";
    wrap.append(comp.node);
    body.append(wrap);
    section.append(head, body);

    head.addEventListener("click", () => comp.focus());
    nodes.push(section);
  }

  todaySlotsEl.replaceChildren(...nodes);
  batchSetPage({ key: "today", tasks: selectable, rerender: () => drawToday() });
  restoreComposerFocus();
}

export async function drawToday(): Promise<void> {
  const [slots, showExisting, data] = await Promise.all([readSlots(), readShowExisting(), nt.data()]);
  renderToday(slots, data.tasks, showExisting);
  const today = todayStr();
  setFab({
    title: zh ? "添加到今天" : "Add to Today",
    // 今天页右下角加号：只默认落到今天的日期，不带默认时间（需要时可在面板里点时间芯片设置）
    composer: { date: today },
    onAdded: () => drawToday(),
  });
  refreshSearch("today");
}

/** 测试/静态文案用：语言相关标题。 */
export const todayTitle = zh ? "今天" : "Today";
