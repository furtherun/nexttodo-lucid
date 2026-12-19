import { zh } from "./core";

/* ============================================================
 * 选择标签：调用宿主原生对话框（plugin.json dialogs: tags）
 *  - 返回选中的标签列表（点“确定”）；取消或关闭返回 null
 *  - 宿主自己的对话框盖在整个窗口上，手机上是底部面板，遮罩与标题栏都归宿主
 * ========================================================== */

export async function pickTags(selected: string[]): Promise<string[] | null> {
  let res: unknown = null;
  try {
    res = await nt.ui.dialog("tags", {
      title: zh ? "选择标签" : "Tags",
      args: { selected: [...selected] },
    });
  } catch {
    return null;
  }
  if (!res || typeof res !== "object" || Array.isArray(res)) return null;
  const raw = (res as { tags?: unknown }).tags;
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const name = item.trim().replace(/^#+/, "").replace(/\s+/g, "").slice(0, 30);
    if (name && !out.includes(name)) out.push(name);
  }
  return out;
}
