import type { Folder, Task } from "@nexttodo/plugin";
import { actions } from "./actions";
import {
  zh,
  FLAG_TAG,
  ROOT_FOLDER_LABEL,
  isOpen,
  isDone,
  tagsOf,
  hasReminder,
  sortManual,
  colorValue,
  timeOf,
  todayStr,
  dateStr,
  parseDate,
  readSlots,
  emptyEl,
} from "./core";
import { taskCard } from "./task-row";
import { batchSetPage } from "./batch";
import { setFab } from "./quick-add";
import { refreshSearch } from "./search";

const boardTitleEl = document.querySelector<HTMLElement>("#board-title")!;
const boardBodyEl = document.querySelector<HTMLElement>("#board-body")!;

type BoardSection = { label?: string; tasks: Task[] };

/** 完成页按完成日期分组的标题：今天 / 昨天 / M月D日（跨年带年份）。 */
function doneDayLabel(day: string, now = new Date()): string {
  const d = parseDate(day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - d.getTime()) / 86400000);
  if (diff === 0) return zh ? "今天" : "Today";
  if (diff === 1) return zh ? "昨天" : "Yesterday";
  const sameYear = d.getFullYear() === now.getFullYear();
  if (zh) {
    const md = `${d.getMonth() + 1}月${d.getDate()}日`;
    return sameYear ? md : `${d.getFullYear()}年${md}`;
  }
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const md = `${months[d.getMonth()]} ${d.getDate()}`;
  return sameYear ? md : `${md}, ${d.getFullYear()}`;
}

/** 文件夹的完整路径（根目录用应用里的叫法），完成页每行在标题下显示所属位置。 */
function folderPathOf(folders: Folder[]): (id: string | null) => string {
  const byId = new Map(folders.map((f) => [f.id, f]));
  return (id) => {
    if (!id) return ROOT_FOLDER_LABEL;
    const parts: string[] = [];
    const seen = new Set<string>();
    let cur = byId.get(id);
    while (cur && !seen.has(cur.id) && parts.length < 20) {
      seen.add(cur.id);
      parts.unshift(cur.name);
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
    return parts.length ? parts.join(" / ") : ROOT_FOLDER_LABEL;
  };
}

/** 完成页：清除按钮的下拉选项（超过一个月 / 超过一年 / 全部）。 */
async function clearDone(btn: HTMLElement, done: Task[]): Promise<void> {
  const DAY = 86400000;
  const now = Date.now();
  let choice: string | null = null;
  try {
    choice = await nt.ui.choose(
      [
        { value: "month", label: zh ? "清除超过一个月的" : "Older than a month" },
        { value: "year", label: zh ? "清除超过一年的" : "Older than a year" },
        { value: "all", label: zh ? "清除全部已完成" : "All completed tasks" },
      ],
      { at: btn },
    );
  } catch {
    return;
  }
  if (!choice) return;
  const targets = done.filter((t) => {
    if (choice === "all") return true;
    const at = t.done_at ?? 0;
    if (choice === "month") return at < now - 30 * DAY;
    return at < now - 365 * DAY;
  });
  if (!targets.length) {
    void nt.ui.toast(zh ? "没有符合条件的已完成事项" : "Nothing to clear");
    return;
  }
  let ok = false;
  try {
    ok = await nt.ui.confirm(
      zh ? `清除 ${targets.length} 项已完成事项？` : `Clear ${targets.length} completed tasks?`,
    );
  } catch {
    return;
  }
  if (!ok) return;
  try {
    await nt.apply(targets.map((t) => ({ op: "task.delete", id: t.id }) as never));
    void nt.ui.toast(zh ? `已清除 ${targets.length} 项` : `Cleared ${targets.length}`);
  } catch {
    void nt.ui.toast(zh ? "清除失败" : "Could not clear");
  }
}

/** 通用板块页：全部 / 旗标 / 紧急 / 完成 / 文件夹。 */
export async function drawBoard(boardId: string): Promise<void> {
  const [{ tasks, folders }, slots] = await Promise.all([nt.data(), readSlots()]);
  const open = tasks.filter(isOpen);

  let title = "";
  let color: string | null = null;
  let emptyIcon = "list";
  let emptyText = "";
  let sections: BoardSection[] = [];
  let fab: Parameters<typeof setFab>[0] = null;
  let doneList: Task[] = [];
  let showClear = false;

  if (boardId.startsWith("folder:")) {
    const fid = boardId.slice(7);
    const f = folders.find((x) => x.id === fid);
    if (!f) {
      setFab(null);
      actions.home();
      return;
    }
    title = f.name;
    color = f.color ?? null;
    emptyIcon = "folder";
    emptyText = zh ? "这个列表里没有未完成的事项" : "No open tasks in this list";
    sections = [{ tasks: sortManual(open.filter((t) => t.folder_id === f.id)) }];
    fab = {
      title: zh ? `添加到「${f.name}」` : `Add to ${f.name}`,
      composer: { folderId: f.id },
      onAdded: () => drawBoard(boardId),
    };
  } else if (boardId === "all") {
    title = zh ? "全部" : "All";
    color = "teal";
    emptyIcon = "list";
    emptyText = zh ? "没有未完成的事项" : "No open tasks";
    sections = [{ tasks: sortManual(open) }];
    fab = {
      title: zh ? "添加到全部" : "Add to All",
      composer: {},
      onAdded: () => drawBoard(boardId),
    };
  } else if (boardId === "flag") {
    title = zh ? "旗标" : "Flagged";
    color = "amber";
    emptyIcon = "flag";
    emptyText = zh ? "没有带标签的事项" : "No tagged tasks";
    const tagged = open.filter((t) => tagsOf(t).length > 0);
    // 旗标标签固定排第一个，其余标签按出现顺序跟在后面
    const tags: string[] = [];
    if (tagged.some((t) => tagsOf(t).includes(FLAG_TAG))) tags.push(FLAG_TAG);
    for (const t of tagged) {
      for (const tag of tagsOf(t)) if (tag !== FLAG_TAG && !tags.includes(tag)) tags.push(tag);
    }
    sections = tags.map((tag) => ({
      label: "#" + tag,
      tasks: sortManual(tagged.filter((t) => tagsOf(t).includes(tag))),
    }));
    fab = {
      title: zh ? "添加到旗标" : "Add to Flagged",
      composer: { flag: true },
      onAdded: () => drawBoard(boardId),
    };
  } else if (boardId === "urgent") {
    title = zh ? "紧急" : "Urgent";
    color = "red";
    emptyIcon = "timer";
    emptyText = zh ? "没有设了提醒的事项" : "No tasks with reminders";
    sections = [{ tasks: sortManual(open.filter(hasReminder)) }];
    fab = {
      title: zh ? "添加到紧急" : "Add to Urgent",
      composer: { date: todayStr(), time: timeOf(slots, "morning"), reminder: true },
      onAdded: () => drawBoard(boardId),
    };
  } else if (boardId === "done") {
    title = zh ? "完成" : "Done";
    color = "green";
    emptyIcon = "circle-check";
    emptyText = zh ? "还没有完成的事项" : "No completed tasks yet";
    // 同应用原生“已完成”页：最近完成的在前，下面按完成日期分组
    doneList = tasks.filter(isDone).sort((a, b) => (b.done_at ?? 0) - (a.done_at ?? 0));
    showClear = doneList.length > 0;
    fab = null;
  } else {
    setFab(null);
    actions.home();
    return;
  }

  boardTitleEl.textContent = title;
  boardTitleEl.style.color = colorValue(color);
  setFab(fab);

  const onChange = () => drawBoard(boardId);
  const nodes: HTMLElement[] = [];
  const listed = boardId === "done" ? doneList : sections.flatMap((s) => s.tasks);

  const total = boardId === "done" ? doneList.length : sections.reduce((n, s) => n + s.tasks.length, 0);
  if (boardId === "done" && showClear) {
    const bar = document.createElement("div");
    bar.className = "done-bar";
    const count = document.createElement("span");
    count.className = "done-count";
    count.textContent = zh ? `${doneList.length} 项已完成` : `${doneList.length} completed`;
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "link done-clear";
    clear.textContent = zh ? "清除" : "Clear";
    clear.setAttribute("aria-haspopup", "menu");
    clear.addEventListener("click", () => void clearDone(clear, doneList));
    bar.append(count, clear);
    nodes.push(bar);
  }

  if (!total) {
    nodes.push(emptyEl(emptyIcon, emptyText));
  } else if (boardId === "done") {
    // 完成页：按完成日期分组（今天 / 昨天 / M月D日），每行显示所属文件夹路径；不可拖动排序
    const pathOf = folderPathOf(folders);
    const ctx = { onChange, folderNameOf: (t: Task) => pathOf(t.folder_id) };
    const groups: { day: string; label: string; tasks: Task[] }[] = [];
    for (const t of doneList) {
      const day = dateStr(new Date(t.done_at ?? 0));
      let g = groups[groups.length - 1];
      if (!g || g.day !== day) {
        g = { day, label: doneDayLabel(day), tasks: [] };
        groups.push(g);
      }
      g.tasks.push(t);
    }
    for (const g of groups) {
      const wrap = document.createElement("section");
      wrap.className = "task-section done-section";
      const head = document.createElement("div");
      head.className = "task-section-head done-sec-head";
      const label = document.createElement("span");
      label.className = "done-sec-label";
      label.textContent = g.label;
      const count = document.createElement("span");
      count.className = "done-sec-count";
      count.textContent = zh ? `${g.tasks.length} 项` : String(g.tasks.length);
      head.append(label, count);
      wrap.append(head, taskCard(g.tasks, ctx));
      nodes.push(wrap);
    }
  } else {
    for (const sec of sections) {
      if (!sec.tasks.length) continue;
      if (sec.label) {
        const wrap = document.createElement("section");
        wrap.className = "task-section";
        const head = document.createElement("div");
        head.className = "task-section-head";
        head.textContent = sec.label;
        wrap.append(head, taskCard(sec.tasks, { onChange }, { sortable: true }));
        nodes.push(wrap);
      } else {
        nodes.push(taskCard(sec.tasks, { onChange }, { sortable: true }));
      }
    }
  }

  boardBodyEl.replaceChildren(...nodes);
  batchSetPage({ key: `board:${boardId}`, tasks: listed, rerender: () => drawBoard(boardId) });
  refreshSearch("board");
}
