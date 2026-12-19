import type { ComposerOpts } from "./composer";

/* ============================================================
 * 右下角悬浮加号：点开宿主原生对话框 dialogs/quick-add
 * 今天 / 旗标 / 紧急 / 全部 / 每个列表页各自配置添加参数。
 * 对话框（标题栏、遮罩、手机上的底部面板）由 nt.ui.dialog 提供，插件只提供里面的编辑区。
 * ========================================================== */

export type FabConfig = {
  /** 对话框标题，如“添加到今天”。 */
  title: string;
  /** 编辑区参数（默认日期、时间、文件夹、预设旗标/提醒）；面板里的选项始终全部展开。 */
  composer: Omit<ComposerOpts, "key" | "editing" | "onAdded" | "alwaysOpen">;
  onAdded: () => void | Promise<void>;
};

const fabEl = document.querySelector<HTMLButtonElement>("#fab")!;

let config: FabConfig | null = null;
let opening = false;

export function initQuickAdd(): void {
  fabEl.addEventListener("click", () => void openQuick());
}

export function setFab(next: FabConfig | null): void {
  config = next;
  if (!next) {
    fabEl.hidden = true;
    return;
  }
  fabEl.hidden = false;
  fabEl.setAttribute("aria-label", next.title);
}

/** 默认值（只留有效的字段）随 args 交给对话框里的编辑区。 */
function quickArgs(c: FabConfig["composer"]): Record<string, string | string[] | boolean> {
  const args: Record<string, string | string[] | boolean> = {};
  if (c.date) args.date = c.date;
  if (c.time) args.time = c.time;
  if (c.folderId) args.folderId = c.folderId;
  if (c.tags && c.tags.length) args.tags = [...c.tags];
  if (c.flag) args.flag = true;
  if (c.reminder) args.reminder = true;
  return args;
}

async function openQuick(): Promise<void> {
  if (!config || opening) return;
  opening = true;
  const cfg = config;
  let res: unknown = null;
  try {
    res = await nt.ui.dialog("quick-add", { title: cfg.title, args: quickArgs(cfg.composer) });
  } catch {
    res = null;
  } finally {
    opening = false;
  }
  // 只有真的添加了事项才重绘（点外面 / 返回关掉的得到 null）
  if (res && typeof res === "object" && (res as { added?: unknown }).added === true) {
    await cfg.onAdded();
  }
}
