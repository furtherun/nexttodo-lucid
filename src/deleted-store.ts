import type { Task } from "@nexttodo/plugin";

/* ============================================================
 * 「最近删除」缓存
 *  - 后台页监听 task.deleted，把被删事项（删除前的完整内容）记进
 *    插件数据（nt.storage 的 recentDeleted），保留 30 天
 *  - 首页 / 最近删除页读取时顺手清掉过期与已在应用里恢复的（同 ID 又存在）
 *  - 恢复：用快照通过 task.create 重新建一条（保留标题、描述、日期、时间、
 *    提醒、重复、标签、原列表、排序键等；附件 / 依赖 / 完成记录不随快照恢复）
 *  - 清空 / 删除：只从这个缓存里永久移除（事项本身早已从应用删除）
 * ========================================================== */

export const DELETED_KEY = "recentDeleted";
export const KEEP_DAYS = 30;
const KEEP_MS = KEEP_DAYS * 24 * 3600_000;
const MAX_ENTRIES = 200;
const MAX_CHARS = 700_000;

export type DeletedEntry = {
  /** 删除前的事项快照。 */
  task: Task;
  /** 删除的时刻（毫秒时间戳）。 */
  deletedAt: number;
};

const zh = nt.context.language === "zh";

export function entryKey(e: DeletedEntry): string {
  return `${e.task.id}:${e.deletedAt}`;
}

function copyTask(task: Task): Task {
  return JSON.parse(JSON.stringify(task)) as Task;
}

function parse(raw: unknown): DeletedEntry[] {
  if (!Array.isArray(raw)) return [];
  const now = Date.now();
  const out: DeletedEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as { task?: unknown; deletedAt?: unknown };
    if (!o.task || typeof o.task !== "object" || Array.isArray(o.task)) continue;
    const t = o.task as Partial<Task>;
    if (typeof t.id !== "string" || typeof t.title !== "string") continue;
    const deletedAt = typeof o.deletedAt === "number" && Number.isFinite(o.deletedAt) ? o.deletedAt : 0;
    if (!deletedAt || now - deletedAt > KEEP_MS) continue;
    out.push({ task: { ...(o.task as Task) }, deletedAt });
  }
  out.sort((a, b) => b.deletedAt - a.deletedAt);
  return out;
}

/** 同一 frame 内串行读写，避免连续删除 / 恢复时互相覆盖。 */
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function save(list: DeletedEntry[]): Promise<void> {
  let trimmed = list.slice(0, MAX_ENTRIES);
  while (trimmed.length && JSON.stringify(trimmed).length > MAX_CHARS) {
    if (trimmed.length === 1) break;
    trimmed = trimmed.slice(0, Math.max(1, Math.floor(trimmed.length * 0.8)));
  }
  if (!trimmed.length) {
    await nt.storage.remove(DELETED_KEY);
    return;
  }
  await nt.storage.set(DELETED_KEY, JSON.parse(JSON.stringify(trimmed)) as never);
}

/**
 * 读取缓存（按删除时间从新到旧）。
 * 自动去掉超过 30 天的；传 activeTaskIds 时还去掉已在应用里恢复的（同 ID 又存在）。
 */
export async function readDeleted(activeTaskIds?: ReadonlySet<string>): Promise<DeletedEntry[]> {
  return serial(async () => {
    let raw: unknown = null;
    try {
      raw = await nt.storage.get(DELETED_KEY);
    } catch {
      raw = null;
    }
    let list = parse(raw);
    if (activeTaskIds) list = list.filter((e) => !activeTaskIds.has(e.task.id));
    const rawCount = Array.isArray(raw) ? raw.length : 0;
    if (rawCount !== list.length) {
      try {
        await save(list);
      } catch {
        /* 写回失败不影响本次展示 */
      }
    }
    return list;
  });
}

/** 记下一条刚被删除的事项（后台页监听 task.deleted 时调用）。 */
export function cacheDeletedTask(task: Task): Promise<void> {
  return serial(async () => {
    let raw: unknown = null;
    try {
      raw = await nt.storage.get(DELETED_KEY);
    } catch {
      raw = null;
    }
    const list = parse(raw).filter((e) => e.task.id !== task.id);
    list.unshift({ task: copyTask(task), deletedAt: Date.now() });
    try {
      await save(list);
    } catch {
      /* 缓存失败不打扰用户 */
    }
  });
}

/** 从缓存里永久移除若干条（按 entryKey）。 */
export function removeDeleted(keys: string[]): Promise<void> {
  const drop = new Set(keys);
  return serial(async () => {
    let raw: unknown = null;
    try {
      raw = await nt.storage.get(DELETED_KEY);
    } catch {
      raw = null;
    }
    const list = parse(raw).filter((e) => !drop.has(entryKey(e)));
    await save(list);
  });
}

export function clearDeleted(): Promise<void> {
  return serial(async () => {
    try {
      await nt.storage.remove(DELETED_KEY);
    } catch {
      /* ignore */
    }
  });
}

/** 确认并清空整个最近删除；返回是否真的清空了。 */
export async function clearDeletedWithConfirm(): Promise<boolean> {
  const list = await readDeleted();
  if (!list.length) return false;
  let ok = false;
  try {
    ok = await nt.ui.confirm(
      zh
        ? `清空最近删除中的 ${list.length} 项？清空后无法恢复。`
        : `Delete all ${list.length} item${list.length > 1 ? "s" : ""} in Recently Deleted? This can't be undone.`,
    );
  } catch {
    return false;
  }
  if (!ok) return false;
  await clearDeleted();
  void nt.ui.toast(zh ? "已清空最近删除" : "Recently Deleted cleared");
  return true;
}

/**
 * 恢复若干条最近删除的事项。
 * target 不传：回到各自原来的列表（原列表已删则回根目录）；
 * target 为 "" 或 null：放到根目录；target 为列表 ID：移到该列表。
 * 返回恢复的条数。
 */
export async function restoreDeletedEntries(
  entries: DeletedEntry[],
  target?: string | null,
): Promise<number> {
  if (!entries.length) return 0;
  const data = await nt.data();
  const folderIds = new Set(data.folders.map((f) => f.id));
  const ops: Record<string, unknown>[] = [];
  const keys: string[] = [];

  for (const entry of entries) {
    const snap = entry.task;
    const op: Record<string, unknown> = { op: "task.create", id: nt.id(), title: snap.title };
    let folderId: string | null = null;
    if (target === undefined) {
      folderId = snap.folder_id && folderIds.has(snap.folder_id) ? snap.folder_id : null;
    } else {
      folderId = target && folderIds.has(target) ? target : null;
    }
    if (folderId) op.folder_id = folderId;
    if (typeof snap.description === "string" && snap.description) op.description = snap.description;
    if (snap.start) op.start = snap.start;
    if (snap.start_time) op.start_time = snap.start_time;
    if (Array.isArray(snap.start_reminders) && snap.start_reminders.length) op.start_reminders = snap.start_reminders;
    if (Array.isArray(snap.remind_at) && snap.remind_at.length) op.remind_at = snap.remind_at;
    if (snap.due) op.due = snap.due;
    else if (snap.due_after) op.due_after = snap.due_after;
    if (snap.sort_key) op.sort_key = snap.sort_key;
    if (Array.isArray(snap.assignees) && snap.assignees.length && folderId && folderId === snap.folder_id) {
      op.assignees = snap.assignees;
    }
    if (Array.isArray(snap.tags) && snap.tags.length) op.tags = snap.tags;
    // 已完成的普通事项保持完成；重复 / 放弃 / 未完成的一律恢复为可做事项
    if (snap.done_at !== null && !snap.dropped && !snap.due?.repeat) {
      op.done = true;
      op.done_at = snap.done_at;
    }
    ops.push(op);
    keys.push(entryKey(entry));
  }

  await nt.apply(ops as never);
  await removeDeleted(keys);
  return ops.length;
}
