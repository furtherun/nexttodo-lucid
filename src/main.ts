import "./style.css";
import { actions } from "./actions";
import { zh, todayStr, type View } from "./core";
import { clearActiveComposer } from "./composer";
import { drawHome, initHome } from "./home";
import { drawToday, todayTitle } from "./today";
import { drawPlan, planTitle } from "./plan";
import { drawBoard } from "./board";
import { drawTrash, initTrash } from "./trash";
import { batchClearPage, initBatch } from "./batch";
import { initSearch, searchEnter } from "./search";
import { initQuickAdd, setFab } from "./quick-add";
import { initPlanToday, initPlanPlan } from "./plan-entry";

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

const homeEl = $("#home");
const todayEl = $("#today");
const planEl = $("#plan");
const boardEl = $("#board");
const trashEl = $("#trash");

/** 手机与窄窗口：官方要求据此适配布局。 */
function applyLayout(): void {
  const narrow = nt.context.layout === "narrow";
  document.documentElement.classList.toggle("narrow", narrow);
  document.documentElement.classList.toggle("wide", !narrow);
}
applyLayout();

/* ---------- 静态文案 ---------- */
$("#today-title").textContent = todayTitle;
$("#plan-title").textContent = planTitle;
$("#today").setAttribute("aria-label", zh ? "今天" : "Today");
$("#plan").setAttribute("aria-label", zh ? "计划" : "Planned");

/* ============================================================
 * 视图切换与导航
 * ========================================================== */

let view: View = "home";
let boardId: string | null = null;
let unregisterBack: (() => void) | null = null;
let currentDay = todayStr();
let currentClock = `${new Date().getHours()}:${new Date().getMinutes()}`;

function show(name: View): void {
  view = name;
  homeEl.hidden = name !== "home";
  todayEl.hidden = name !== "today";
  planEl.hidden = name !== "plan";
  boardEl.hidden = name !== "board";
  trashEl.hidden = name !== "trash";
}

/* ---------- 宿主层级（返回栈） ---------- */

/** 去掉当前层级（宿主少一层返回）。 */
function leaveSub(): void {
  unregisterBack?.();
  unregisterBack = null;
}

/** 子页：挂一层返回首页（标题留空，标题由页面自绘）。 */
function registerSubLevel(): void {
  unregisterBack = nt.ui.onBack(() => goHome(), { title: "" });
}

function goHome(): void {
  leaveSub();
  batchClearPage();
  clearActiveComposer();
  setFab(null);
  boardId = null;
  show("home");
  searchEnter("home", false);
  window.scrollTo(0, 0);
  void drawHome();
}

async function openBoard(id: string): Promise<void> {
  batchClearPage();
  clearActiveComposer();
  setFab(null);
  if (id === "today") {
    show("today");
    searchEnter("today", false);
    await drawToday();
  } else if (id === "plan") {
    show("plan");
    searchEnter("plan", false);
    await drawPlan();
  } else if (id === "trash") {
    show("trash");
    await drawTrash();
  } else {
    boardId = id;
    show("board");
    searchEnter("board", id === "done");
    await drawBoard(id);
  }
  // 等待期间可能已返回首页（如文件夹不存在）
  if (view === "home") return;
  window.scrollTo(0, 0);
  // 宿主（桌面 Page.main-title / 手机 .large-title）会显示 level 标题且颜色不可改；
  // 传空 title 把宿主大标题置空，由页面内自绘的彩色大标题独占。
  registerSubLevel();
}

actions.open = (id) => void openBoard(id);
actions.home = goHome;

/* ============================================================
 * 重绘：数据 / 上下文变化，跨天
 * ========================================================== */

/** 用户正在输入框/多行编辑区里打字（含草稿）时不重绘，避免打断输入、吞掉光标与撤销记录。 */
function typing(): boolean {
  const a = document.activeElement;
  return (a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement) && a.value.length > 0;
}

let pendingRedraw = false;
function redraw(): void {
  applyLayout();
  if (typing()) {
    pendingRedraw = true;
    return;
  }
  pendingRedraw = false;
  if (view === "today") void drawToday();
  else if (view === "plan") void drawPlan();
  else if (view === "board" && boardId) void drawBoard(boardId);
  else if (view === "trash") void drawTrash();
  else if (view === "home") void drawHome();
}

nt.on("data", () => redraw());
nt.on("context", () => redraw());

/** 回到前台只在必要时重绘：不在聚焦/点击的瞬间重建 DOM，避免吞掉第一次点击。 */
function refreshIfTimeChanged(): void {
  const t = todayStr();
  // 跨天一定要重画；今天/计划页的「已过时刻算逾期」还依赖当前时刻，
  // 时间流过某个事项的时刻时也要刷新标识（这两页没有可拖动排序，重建不会打断手势）。
  const clock = `${new Date().getHours()}:${new Date().getMinutes()}`;
  const need =
    t !== currentDay ||
    ((view === "today" || view === "plan") && clock !== currentClock) ||
    view === "trash";
  currentDay = t;
  currentClock = clock;
  if (need) redraw();
}

document.addEventListener("focusout", () => {
  setTimeout(() => {
    if (pendingRedraw && !typing()) redraw();
  }, 0);
});

setInterval(refreshIfTimeChanged, 60_000);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refreshIfTimeChanged();
});
window.addEventListener("focus", refreshIfTimeChanged);

/* ---------- 启动 ---------- */
initSearch();
initQuickAdd();
initPlanToday(() => redraw());
initPlanPlan(() => redraw());
initHome();
initTrash();
initBatch();
void drawHome();

/* 后台页会把刚删除的事项写进「最近删除」缓存；这里等它写完再刷新一次 */
let recentRefresh = 0;
nt.on("task.deleted", () => {
  window.clearTimeout(recentRefresh);
  recentRefresh = window.setTimeout(() => {
    if (view === "home") void drawHome();
    else if (view === "trash") void drawTrash();
  }, 350);
});
