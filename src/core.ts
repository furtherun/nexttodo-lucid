import type { Task } from "@nexttodo/plugin";

export type Slot = "morning" | "afternoon" | "evening";
export type View = "home" | "today" | "plan" | "board" | "trash";
/** 月份默认落在哪一天：月初(1) / 月末(last) / 固定某号(day)。 */
export type MonthDay = { mode: "start" | "end" | "fixed"; day: number };
export type Stats = { today: number; planned: number; all: number; flagged: number; urgent: number; done: number };
export type TileId = "today" | "plan" | "all" | "flag" | "urgent" | "done";
export type Tile = {
  id: TileId;
  title: string;
  color: string;
  icon: string;
  count: (s: Stats) => number;
  /** 不在宫格上显示数量（完成事项可能很多，进板块里再看）。 */
  hideCount?: boolean;
};

export const SLOTS: Slot[] = ["morning", "afternoon", "evening"];
export const SLOTS_KEY = "slots";
export const MONTHDAY_KEY = "monthDay";
export const SHOW_EXISTING_KEY = "showExisting";
export const GRID_KEY = "homeGrid";

/** 首页宫格配置：隐藏了哪些预设宫格、把哪些列表置顶成了宫格，以及所有格子的顺序。 */
export type GridConfig = {
  hidden: TileId[];
  pinned: string[];
  /** 宫格里所有格子的顺序：预设宫格 id 或置顶列表 id（隐藏的预设也保留位置，重新显示时回到原位）。 */
  order: string[];
};
export const DEFAULT_SLOTS: Record<Slot, string> = { morning: "09:00", afternoon: "14:00", evening: "20:00" };
export const DEFAULT_MONTHDAY: MonthDay = { mode: "start", day: 1 };

export const zh = nt.context.language === "zh";
/** 快捷添加里「旗标」写进事项的标签名：有标签的事项即进入旗标板块。 */
export const FLAG_TAG = zh ? "旗标" : "Flag";
/** 根目录在应用里的叫法：没放进任何列表的事项都在这里，也是快速添加的默认去向。 */
export const ROOT_FOLDER_LABEL = zh ? "根目录" : "Top level";

export const slotLabel: Record<Slot, string> = zh
  ? { morning: "上午", afternoon: "下午", evening: "今晚" }
  : { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

/** 首页六宫格：颜色从主题的 14 个预设色里选，浅色/深色下由主题自己保证对比度。 */
export const TILES: Tile[] = [
  { id: "today", title: zh ? "今天" : "Today", color: "blue", icon: "calendar", count: (s) => s.today },
  { id: "plan", title: zh ? "计划" : "Planned", color: "indigo", icon: "calendar", count: (s) => s.planned },
  { id: "all", title: zh ? "全部" : "All", color: "teal", icon: "list", count: (s) => s.all },
  { id: "flag", title: zh ? "旗标" : "Flagged", color: "amber", icon: "flag", count: (s) => s.flagged },
  { id: "urgent", title: zh ? "紧急" : "Urgent", color: "red", icon: "timer", count: (s) => s.urgent },
  { id: "done", title: zh ? "完成" : "Done", color: "green", icon: "circle-check", count: (s) => s.done, hideCount: true },
];

const PRESET_COLORS = new Set([
  "red", "orange", "amber", "yellow", "lime", "green", "teal", "cyan", "blue", "indigo", "purple", "pink", "brown", "gray",
]);

/* ---------- 日期 ---------- */

/** 本地“今天”，YYYY-MM-DD。不用 toISOString()（UTC 会在午夜前后错位）。 */
export function dateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function todayStr(): string {
  return dateStr(new Date());
}
/** 解析 YYYY-MM-DD 为本地 Date（避免 new Date("YYYY-MM-DD") 被当 UTC）。 */
export function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}
export function addDays(base: Date, n: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}

/** 下一个整点（HH:MM + 对应日期）：现在 14:27 → 15:00 今天；23 点后 → 00:00 明天。 */
export function nextHour(): { date: string; time: string } {
  const now = new Date();
  const h = now.getHours();
  if (h < 23) {
    return { date: todayStr(), time: `${String(h + 1).padStart(2, "0")}:00` };
  }
  return { date: dateStr(addDays(now, 1)), time: "00:00" };
}

/**
 * 给「还没设时间」的事项补一个下一个整点。
 * 已有日期就沿用它；事项是今天、而下一个整点已跨到明天时，日期跟着挪一天（免得时间落在过去）。
 */
export function nextHourTime(dueDate?: string): { date: string; time: string } {
  const nh = nextHour();
  const today = todayStr();
  if (!dueDate) return nh;
  if (dueDate === today && nh.date !== today) return nh;
  return { date: dueDate, time: nh.time };
}

/** 短日期文案：今天/明天/后天 -> 否则 M月D日。 */
export function shortDate(date: string): string {
  const d = parseDate(date);
  const now = parseDate(todayStr());
  const diff = Math.round((d.getTime() - now.getTime()) / 86400000);
  if (zh) {
    if (diff === 0) return "今天";
    if (diff === 1) return "明天";
    if (diff === 2) return "后天";
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === 2) return "Day after";
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/** 月份落到哪一天，兼容该月天数（如 2 月没有 31 号）。 */
export function dayInMonth(year: number, monthIndex: number, cfg: MonthDay): number {
  const last = new Date(year, monthIndex + 1, 0).getDate();
  if (cfg.mode === "end") return last;
  if (cfg.mode === "fixed") return Math.min(Math.max(1, cfg.day), last);
  return 1;
}

/* ---------- 事项、文件夹 ---------- */

/** 未完成（还没打勾、也没有放弃）。 */
export function isOpen(t: Task): boolean {
  return t.done_at === null;
}
/** 完成（打勾完成，不含放弃）。 */
export function isDone(t: Task): boolean {
  return t.done_at !== null && !t.dropped;
}
export function tagsOf(t: Task): string[] {
  return Array.isArray(t.tags) ? t.tags : [];
}
/** 设了提醒（按截止、按开始或单独的时刻）。 */
export function hasReminder(t: Task): boolean {
  return Boolean(t.due?.reminders?.length || t.start_reminders?.length || t.remind_at?.length);
}

export function minutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}
export function slotOf(time: string): Slot {
  const m = minutes(time);
  if (m < 12 * 60) return "morning";
  if (m < 18 * 60) return "afternoon";
  return "evening";
}
export function timeOf(slots: Record<Slot, string>, slot: Slot): string {
  return slots[slot] ?? DEFAULT_SLOTS[slot];
}

export function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** 未完成事项排序：有截止的按日期时间在前，没有截止的按创建时间在后。 */
/** 手动顺序：按事项的 sort_key，用于可拖动排序的列表。 */
export function sortManual(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => cmpStr(a.sort_key ?? "", b.sort_key ?? "") || cmpStr(a.id, b.id));
}

/** 已逾期：还没完成、截止日期早于今天。按截止日期时间从早到晚。 */
export function overdueTasks(tasks: Task[], today = todayStr()): Task[] {
  return tasks
    .filter((t) => isOpen(t) && t.due?.date && t.due.date < today)
    .sort((a, b) => {
      const d = cmpStr(a.due?.date ?? "", b.due?.date ?? "");
      if (d) return d;
      return (a.due?.time ?? "").localeCompare(b.due?.time ?? "") || cmpStr(a.sort_key ?? "", b.sort_key ?? "");
    });
}

/** 判断一件事项是否已过期：截止日期早于今天，或就是今天但设的时刻已经过去。 */
export function isOverdue(t: Task, now = new Date()): boolean {
  if (!isOpen(t)) return false;
  const due = t.due;
  if (!due?.date) return false;
  const today = todayStr();
  if (due.date < today) return true;
  if (due.date === today && due.time) {
    // 今天、设了具体时刻：时刻已过即逾期
    const m = minutes(due.time);
    if (m < now.getHours() * 60 + now.getMinutes()) return true;
  }
  return false;
}

export function computeStats(tasks: Task[]): Stats {
  const open = tasks.filter(isOpen);
  return {
    today: open.filter((t) => t.due?.date === todayStr()).length,
    planned: open.filter((t) => t.due != null).length,
    all: open.length,
    flagged: open.filter((t) => tagsOf(t).length > 0).length,
    urgent: open.filter(hasReminder).length,
    done: tasks.filter(isDone).length,
  };
}

/** 文件夹颜色转 CSS 颜色：预设名走主题变量，自定义 #rrggbb 原样用。 */
export function colorValue(color: string | null): string {
  if (!color) return "var(--nt-primary)";
  if (PRESET_COLORS.has(color)) return `var(--nt-color-${color})`;
  if (color.charAt(0) === "#" && color.length === 7) return color;
  return "var(--nt-primary)";
}

/* ---------- 设置读取 ---------- */

export async function readSlots(): Promise<Record<Slot, string>> {
  const saved = await nt.storage.get(SLOTS_KEY);
  const out = { ...DEFAULT_SLOTS };
  if (saved && typeof saved === "object") {
    const obj = saved as Record<string, unknown>;
    for (const slot of SLOTS) {
      const v = obj[slot];
      if (typeof v === "string" && /^\d{2}:\d{2}$/.test(v)) out[slot] = v;
    }
  }
  return out;
}
export async function readMonthDay(): Promise<MonthDay> {
  const saved = await nt.storage.get(MONTHDAY_KEY);
  if (saved && typeof saved === "object") {
    const obj = saved as Record<string, unknown>;
    const mode = obj.mode;
    const day = Number(obj.day);
    if (mode === "start" || mode === "end" || mode === "fixed") {
      return { mode, day: Number.isFinite(day) && day >= 1 && day <= 31 ? day : 1 };
    }
  }
  return { ...DEFAULT_MONTHDAY };
}
export async function readShowExisting(): Promise<boolean> {
  const saved = await nt.storage.get(SHOW_EXISTING_KEY);
  return typeof saved === "boolean" ? saved : true;
}

const TILE_IDS = new Set<string>(TILES.map((t) => t.id));

/** 把宫格顺序整理成：不重复、包含全部预设宫格、只保留 pinned 里的列表（新置顶的列表接在末尾）。 */
function normalizeGrid(rawOrder: string[], rawPinned: string[]): { order: string[]; pinned: string[] } {
  const pinnedSet = new Set<string>();
  for (const id of rawPinned) {
    if (typeof id === "string" && id && !TILE_IDS.has(id)) pinnedSet.add(id);
  }
  const seen = new Set<string>();
  const order: string[] = [];
  const add = (id: string) => {
    if (!id || seen.has(id)) return;
    if (TILE_IDS.has(id) || pinnedSet.has(id)) {
      seen.add(id);
      order.push(id);
    }
  };
  for (const id of rawOrder) add(id);
  for (const tile of TILES) add(tile.id);
  for (const id of rawPinned) add(id);
  return { order, pinned: order.filter((id) => !TILE_IDS.has(id)) };
}

/** 以新的宫格顺序生成配置（置顶列表随顺序自动同步：不在顺序里的列表即取消置顶）。 */
export function withGridOrder(cfg: GridConfig, order: string[]): GridConfig {
  const norm = normalizeGrid(order, order);
  return { ...cfg, order: norm.order, pinned: norm.pinned };
}

/** 宫格配置：隐藏的预设宫格 + 置顶的列表 + 完整顺序（兼容旧版没有 order 的数据）。 */
export async function readGridConfig(): Promise<GridConfig> {
  const saved = await nt.storage.get(GRID_KEY);
  const out: GridConfig = { hidden: [], pinned: [], order: [] };
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    return withGridOrder(out, []);
  }
  const obj = saved as Record<string, unknown>;
  if (Array.isArray(obj.hidden)) {
    for (const id of obj.hidden) {
      if (typeof id === "string" && TILE_IDS.has(id) && !out.hidden.includes(id as TileId)) {
        out.hidden.push(id as TileId);
      }
    }
  }
  const rawPinned: string[] = [];
  if (Array.isArray(obj.pinned)) {
    for (const id of obj.pinned) {
      if (typeof id === "string" && id && !rawPinned.includes(id)) rawPinned.push(id);
    }
  }
  const rawOrder: string[] = [];
  if (Array.isArray(obj.order)) {
    for (const id of obj.order) {
      if (typeof id === "string" && id) rawOrder.push(id);
    }
  }
  const norm = normalizeGrid(rawOrder, rawPinned);
  out.order = norm.order;
  out.pinned = norm.pinned;
  return out;
}
export async function writeGridConfig(cfg: GridConfig): Promise<void> {
  const norm = normalizeGrid(cfg.order, cfg.pinned);
  await nt.storage.set(GRID_KEY, { hidden: [...cfg.hidden], pinned: norm.pinned, order: norm.order });
}

/** 长按（触屏）/ 按住（鼠标）500ms：不移动就触发；移动、松开或离开会取消。触发后吞掉紧跟着的这一次点击。 */
export function attachLongPress(el: HTMLElement, onLongPress: () => void, delay = 500): void {
  let timer = 0;
  let active = false;
  let pressed = false;
  let fired = false;
  let resetTimer = 0;
  let startX = 0;
  let startY = 0;
  const clear = () => {
    pressed = false;
    if (!active) return;
    active = false;
    window.clearTimeout(timer);
  };
  el.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    fired = false;
    window.clearTimeout(resetTimer);
    pressed = true;
    active = true;
    startX = e.clientX;
    startY = e.clientY;
    timer = window.setTimeout(() => {
      if (!active) return;
      active = false;
      fired = true;
      try {
        void nt.device?.vibrate?.(8)?.catch?.(() => {});
      } catch {
        /* ignore */
      }
      onLongPress();
    }, delay);
  });
  el.addEventListener("pointermove", (e) => {
    if (!active) return;
    if (Math.abs(e.clientX - startX) > 8 || Math.abs(e.clientY - startY) > 8) clear();
  });
  const release = () => {
    clear();
    // 长按触发后一直按住也不怕：等抬手后的这一次 click 过去再复位
    if (fired) {
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        fired = false;
      }, 500);
    }
  };
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  el.addEventListener("pointerleave", release);
  el.addEventListener(
    "click",
    (e) => {
      if (!fired) return;
      fired = false;
      window.clearTimeout(resetTimer);
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  el.addEventListener("contextmenu", (e) => {
    if (pressed || fired) e.preventDefault();
  });
}

/* ---------- DOM 小工具 ---------- */

export function iconEl(name: string, size = 18): HTMLElement {
  const ic = document.createElement("nt-icon");
  ic.setAttribute("name", name);
  ic.setAttribute("size", String(size));
  ic.setAttribute("aria-hidden", "true");
  return ic;
}

export function emptyEl(icon: string, text: string, sub?: string): HTMLElement {
  const empty = document.createElement("nt-empty");
  empty.setAttribute("icon", icon);
  empty.textContent = text;
  if (sub) {
    const child = document.createElement("span");
    child.setAttribute("slot", "sub");
    child.textContent = sub;
    empty.append(child);
  }
  return empty;
}

/* ---------- 新建事项 ---------- */

export type NewTaskOpts = {
  date?: string;
  time?: string;
  folderId?: string;
  /** 到期提醒：进「紧急」板块。 */
  reminder?: boolean;
  /** 加「旗标」标签：进「旗标」板块。 */
  flag?: boolean;
  /** 直接指定事项的标签（可新建标签名）。 */
  tags?: string[];
  /** 重复规则（官方 Repeat 结构）；不传就是不重复。 */
  repeat?: { every: number; unit: "day" | "week" | "month"; from: "due" | "done"; days?: number[]; until?: string } | null;
  /** 新建时排在列表的位置（不传则按应用里的“新事项位置”设置）。 */
  sortKey?: string;
  /** 标题超过应用上限时，全文放这里（题干被截短后不丢内容）。 */
  description?: string;
};

export async function createTask(title: string, opts: NewTaskOpts = {}): Promise<void> {
  const clean = title.trim();
  if (!clean) return;
  const id = nt.id();
  const op: Record<string, unknown> = { op: "task.create", id, title: clean };
  if (opts.folderId) op.folder_id = opts.folderId;
  if (opts.sortKey) op.sort_key = opts.sortKey;
  if (opts.date) {
    const due: Record<string, unknown> = { date: opts.date };
    if (opts.time) due.time = opts.time;
    if (opts.reminder) due.reminders = [{ before: 0 }];
    if (opts.repeat) due.repeat = { ...opts.repeat };
    op.due = due;
  }
  const tags: string[] = [];
  for (const tag of opts.tags ?? []) {
    const clean = tag.trim().replace(/^#+/, "");
    if (clean && !tags.includes(clean)) tags.push(clean);
  }
  if (opts.flag && !tags.includes(FLAG_TAG)) tags.push(FLAG_TAG);
  if (tags.length) op.tags = tags;
  const ops: Record<string, unknown>[] = [op];
  if (opts.description) ops.push({ op: "task.update", id, description: opts.description });
  await nt.apply(ops as never);
  await nt.ui.toast(opts.description ? (zh ? "已添加，长文本已存入描述" : "Added — full text saved in the notes") : zh ? "已添加" : "Added");
}
