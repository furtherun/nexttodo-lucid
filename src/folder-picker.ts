import { zh } from "./core";

/* ============================================================
 * 选择列表：调用自绘对话框（plugin.json dialogs: pick-folder）
 *  - 列出根目录与全部列表，最后可「添加清单」新建一个并选中
 *  - 返回 { folderId }（空串表示根目录）；取消或关闭返回 null
 * ========================================================== */

export async function pickFolder(current: string): Promise<{ folderId: string } | null> {
  let res: unknown = null;
  try {
    res = await nt.ui.dialog("pick-folder", {
      title: zh ? "选择列表" : "Choose a list",
      args: { selected: current },
    });
  } catch {
    return null;
  }
  if (!res || typeof res !== "object" || Array.isArray(res)) return null;
  const id = (res as { folderId?: unknown }).folderId;
  if (typeof id !== "string") return null;
  return { folderId: id };
}
