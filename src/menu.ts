/* ============================================================
 * 动作菜单：首页三点 / 列表长按的选项列表。
 * 用宿主的 nt.ui.dialog 打开（dialogs: action-menu）：宿主遮罩盖住整个窗口，
 * 连插件 iframe 外面的页面标题栏一起变暗——自绘遮罩做不到这一点。
 * ========================================================== */

export type ActionMenuItem = {
  value: string;
  label: string;
  icon: string;
  danger?: boolean;
};

export type ActionMenuOpts = {
  /** 菜单标题（做宿主对话框的标题栏文字）。 */
  title?: string;
  items: ActionMenuItem[];
};

export async function openActionMenu(opts: ActionMenuOpts): Promise<string | null> {
  let res: unknown = null;
  try {
    res = await nt.ui.dialog("action-menu", {
      title: opts.title ?? "",
      args: { items: opts.items },
    });
  } catch {
    return null;
  }
  return typeof res === "string" ? res : null;
}
