import type { Folder, Task } from "@nexttodo/plugin";
import { zh, iconEl, isOpen, isDone, tagsOf, sortManual, emptyEl } from "./core";
import { taskCard } from "./task-row";
import { batchSuspend } from "./batch";

/* ============================================================
 * 全页面搜索：每个页面标题下有搜索框
 *  - 匹配标题、描述、文件夹名与标签（支持 #标签、多词同时匹配）
 *  - 结果按文件夹（列表）分组；没有文件夹的归“未分类”
 *  - 搜索框下显示「N 项完成」和右侧「显示 / 隐藏」切换已完成事项
 *  - 除「完成」页外，已完成事项默认折叠
 * ========================================================== */

export type SearchView = "home" | "today" | "plan" | "board";

type ViewState = {
  query: string;
  showDone: boolean;
  seq: number;
  input: HTMLInputElement;
  results: HTMLElement;
  content: HTMLElement;
};

const state = {} as Record<SearchView, ViewState>;

function contentFor(view: SearchView): HTMLElement {
  const sel =
    view === "home" ? "#home-body" : view === "today" ? "#today-slots" : view === "plan" ? "#plan-groups" : "#board-body";
  return document.querySelector<HTMLElement>(sel)!;
}

export function initSearch(): void {
  const views: SearchView[] = ["home", "today", "plan", "board"];
  for (const view of views) {
    const input = document.querySelector<HTMLInputElement>(`[data-search="${view}"]`)!;
    const results = document.querySelector<HTMLElement>(`[data-results="${view}"]`)!;
    const st: ViewState = {
      query: "",
      showDone: false,
      seq: 0,
      input,
      results,
      content: contentFor(view),
    };
    state[view] = st;
    input.placeholder = zh ? "搜索事项、列表或 #标签" : "Search tasks, lists or #tags";
    input.setAttribute("aria-label", zh ? "搜索" : "Search");
    input.addEventListener("input", () => {
      st.query = input.value.trim();
      st.seq += 1;
      void render(view);
    });
    input.addEventListener("search", () => {
      st.query = input.value.trim();
      st.seq += 1;
      void render(view);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        input.value = "";
        st.query = "";
        st.seq += 1;
        void render(view);
        input.blur();
      }
    });
  }
}

function applyVisibility(view: SearchView): void {
  const st = state[view];
  const searching = st.query.length > 0;
  // 搜索结果盖住页面内容时暂停列表批量操作；清空搜索后恢复
  batchSuspend(searching);
  st.content.hidden = searching;
  st.results.hidden = !searching;
  if (!searching) st.results.replaceChildren();
}

/** 进入某个视图时：设定已完成事项的默认折叠状态（完成页展开，其余折叠），并按需重绘搜索。 */
export function searchEnter(view: SearchView, defaultShowDone: boolean): void {
  const st = state[view];
  if (!st) return;
  st.showDone = defaultShowDone;
  if (st.query) void render(view);
  else applyVisibility(view);
}

/** 清空某页搜索框。 */
export function clearSearch(view: SearchView): void {
  const st = state[view];
  if (!st) return;
  st.input.value = "";
  st.query = "";
  st.seq += 1;
  applyVisibility(view);
}

/** 数据变化后刷新当前页的搜索结果（没有搜索词时不做事）。 */
export function refreshSearch(view: SearchView): void {
  const st = state[view];
  if (st?.query) void render(view);
}

function matchesQuery(q: string, tasks: Task[], folders: Folder[]): Task[] {
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  const tagTokens = tokens.filter((t) => t.startsWith("#") && t.length > 1).map((t) => t.slice(1));
  const words = tokens.filter((t) => !(t.startsWith("#") && t.length > 1));
  const folderNames = new Map(folders.map((f) => [f.id, f.name.toLowerCase()]));
  return tasks.filter((t) => {
    const tags = tagsOf(t).map((x) => x.toLowerCase());
    for (const tg of tagTokens) if (!tags.includes(tg)) return false;
    if (!words.length) return true;
    const hay = [t.title, t.description ?? "", t.folder_id ? folderNames.get(t.folder_id) ?? "" : "", ...tagsOf(t)]
      .join("\n")
      .toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

function groupHead(folder: Folder | null): HTMLElement {
  const head = document.createElement("div");
  head.className = "search-group-head";
  if (folder) {
    const glyph = document.createElement("nt-glyph");
    glyph.setAttribute("icon", folder.icon ?? "");
    if (folder.color) glyph.setAttribute("color", folder.color);
    glyph.setAttribute("size", "18");
    glyph.setAttribute("aria-hidden", "true");
    head.append(glyph);
  } else {
    const ic = iconEl("folder", 16);
    ic.classList.add("search-root-ico");
    head.append(ic);
  }
  const name = document.createElement("span");
  name.className = "search-group-name";
  name.textContent = folder ? folder.name : zh ? "未分类" : "Uncategorized";
  head.append(name);
  return head;
}

async function render(view: SearchView): Promise<void> {
  const st = state[view];
  if (!st) return;
  const q = st.query;
  const seq = st.seq;
  if (!q) {
    applyVisibility(view);
    return;
  }
  const { tasks, folders } = await nt.data();
  if (seq !== st.seq || st.query !== q) return;

  applyVisibility(view);

  const matched = matchesQuery(q, tasks, folders);
  const open = matched.filter(isOpen);
  const done = matched.filter(isDone).sort((a, b) => (b.done_at ?? 0) - (a.done_at ?? 0));
  const showDone = st.showDone;

  const nodes: HTMLElement[] = [];
  if (!matched.length) {
    st.results.replaceChildren(
      emptyEl("search", zh ? "没有找到相关事项" : "Nothing found", zh ? "换个关键词试试" : "Try another word"),
    );
    return;
  }

  /* ---- 搜索框下面：已完成数量 + 显示/隐藏 ---- */
  const summary = document.createElement("div");
  summary.className = "search-summary";
  const countEl = document.createElement("span");
  countEl.className = "search-done-count";
  countEl.textContent = zh ? `${done.length} 项完成` : `${done.length} completed`;
  summary.append(countEl);
  if (done.length) {
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "search-toggle";
    toggle.textContent = showDone ? (zh ? "隐藏" : "Hide") : zh ? "显示" : "Show";
    toggle.setAttribute("aria-pressed", String(showDone));
    toggle.addEventListener("click", () => {
      st.showDone = !st.showDone;
      void render(view);
    });
    summary.append(toggle);
  }
  nodes.push(summary);

  /* ---- 按文件夹分组 ---- */
  const folderById = new Map(folders.map((f) => [f.id, f]));
  const groups = new Map<string | null, { open: Task[]; done: Task[] }>();
  const ensure = (id: string | null) => {
    let g = groups.get(id);
    if (!g) {
      g = { open: [], done: [] };
      groups.set(id, g);
    }
    return g;
  };
  for (const t of open) ensure(t.folder_id && folderById.has(t.folder_id) ? t.folder_id : null).open.push(t);
  for (const t of done) ensure(t.folder_id && folderById.has(t.folder_id) ? t.folder_id : null).done.push(t);

  const orderedIds: (string | null)[] = [
    ...folders.map((f) => f.id).filter((id) => groups.has(id)),
    ...(groups.has(null) ? [null] : []),
  ];

  const onChange = () => refreshSearch(view);
  for (const id of orderedIds) {
    const g = groups.get(id)!;
    const list = [...sortManual(g.open), ...(showDone ? sortManual(g.done) : [])];
    if (!list.length) continue;
    const section = document.createElement("section");
    section.className = "search-group";
    section.append(groupHead(id ? folderById.get(id) ?? null : null));
    section.append(taskCard(list, { onChange }, { sortable: true }));
    nodes.push(section);
  }

  if (open.length === 0 && done.length > 0 && !showDone) {
    const hint = document.createElement("div");
    hint.className = "search-hint";
    hint.textContent = zh ? "已完成的事项已折叠，点右上「显示」查看" : "Completed tasks are hidden. Tap Show to see them.";
    nodes.push(hint);
  }

  st.results.replaceChildren(...nodes);
}
