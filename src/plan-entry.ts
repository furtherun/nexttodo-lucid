import { zh } from "./core";

/* ============================================================
 * 规划入口：今天页的「规划今天」与计划页的「规划计划」
 *  - 都点开宿主原生对话框 dialogs/plan-today
 *  - 标题栏、遮罩、手机上的底部面板（可下滑收起）都由 nt.ui.dialog 提供
 *  - 对话框里的列表与快捷键在 src/dialog-plan.ts
 *  - scope 传给对话框，决定列出哪些事项、用什么标题
 * ========================================================== */

export type PlanScope = "today" | "plan";

/** 今天页的「规划今天」与计划页的「规划计划」。 */
export function openPlan(scope: PlanScope, onClosed?: () => void): void {
  void (async () => {
    try {
      await nt.ui.dialog("plan-today", {
        title: scope === "today" ? (zh ? "规划今天" : "Plan today") : zh ? "规划计划" : "Plan planned",
        args: { scope },
      });
    } catch {
      /* 别的面板还开着等情况：直接忽略 */
    }
    onClosed?.();
  })();
}

/** 今天页顶部的「规划今天」。 */
export function initPlanToday(onClosed?: () => void): void {
  const linkEl = document.querySelector<HTMLButtonElement>("#plan-today");
  if (!linkEl) return;
  linkEl.textContent = zh ? "规划今天" : "Plan today";
  linkEl.addEventListener("click", () => openPlan("today", onClosed));
}

/** 计划页顶部的「规划」。 */
export function initPlanPlan(onClosed?: () => void): void {
  const linkEl = document.querySelector<HTMLButtonElement>("#plan-plan");
  if (!linkEl) return;
  linkEl.textContent = zh ? "规划" : "Plan";
  linkEl.addEventListener("click", () => openPlan("plan", onClosed));
}
