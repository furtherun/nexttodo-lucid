import { zh } from "./core";

/* ============================================================
 * 今天页「规划今天」入口：点开宿主原生对话框 dialogs/plan-today
 *  - 标题栏、遮罩、手机上的底部面板（可下滑收起）都由 nt.ui.dialog 提供
 *  - 对话框里的列表与三个快捷键在 src/dialog-plan.ts
 * ========================================================== */

const linkEl = document.querySelector<HTMLButtonElement>("#plan-today")!;

export function openPlanToday(onClosed?: () => void): void {
  void (async () => {
    try {
      await nt.ui.dialog("plan-today", { title: zh ? "规划今天" : "Plan today", args: {} });
    } catch {
      /* 别的面板还开着等情况：直接忽略 */
    }
    onClosed?.();
  })();
}

export function initPlanToday(onClosed?: () => void): void {
  linkEl.textContent = zh ? "规划今天" : "Plan today";
  linkEl.addEventListener("click", () => openPlanToday(onClosed));
}
