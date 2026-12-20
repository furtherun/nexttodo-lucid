import type { Repeat } from "@nexttodo/plugin";
import { zh } from "./core";

/* ============================================================
 * 重复规则：三处入口（今天/计划行内编辑、右下角加号对话框、事项详情快捷修改）共用。
 *  - 菜单项按官方重复菜单的叫法：每天 / 每周 / 每个工作日 / 每月 / 自定义（另有「不重复」用来关掉）
 *  - 数据结构就是官方的 Repeat：{ every, unit, from, days?, until? }
 *  - 宿主没有开放「打开原生重复配置」的接口，自定义由插件自绘，但字段与官方一一对应，
 *    写回后应用里的显示与原生一致。
 * ============================================================ */

/** 官方 Repeat 的形状。 */
export type RepeatRule = Repeat;

/** 菜单里的一项。custom 表示交给「自定义」对话框。 */
export type RepeatChoice = "none" | "day" | "week" | "workday" | "month" | "custom";

/** 周一=1，周日=7（官方同）。 */
export const WEEKDAYS: { value: number; label: string }[] = [
  { value: 1, label: zh ? "一" : "M" },
  { value: 2, label: zh ? "二" : "T" },
  { value: 3, label: zh ? "三" : "W" },
  { value: 4, label: zh ? "四" : "T" },
  { value: 5, label: zh ? "五" : "F" },
  { value: 6, label: zh ? "六" : "S" },
  { value: 7, label: zh ? "日" : "S" },
];

/** 普通工作日：周一到周五，按周重复（官方的 days 是周一=1、周日=7）。 */
export const WORKDAYS = [1, 2, 3, 4, 5];

/** 菜单选项：按官方重复菜单的顺序。 */
export function repeatOptions(): { value: RepeatChoice; label: string }[] {
  return [
    { value: "none", label: zh ? "不重复" : "No repeat" },
    { value: "day", label: zh ? "每天" : "Every day" },
    { value: "week", label: zh ? "每周" : "Every week" },
    { value: "workday", label: zh ? "每个工作日" : "Every weekday" },
    { value: "month", label: zh ? "每月" : "Every month" },
    { value: "custom", label: zh ? "自定义…" : "Custom…" },
  ];
}

/** 一个预设选项对应的规则；custom 返回 null（要进自定义对话框）。 */
export function repeatFromChoice(choice: RepeatChoice, base?: RepeatRule | null): RepeatRule | null {  const from = base?.from ?? "due";
  switch (choice) {
    case "none":
      return null;
    case "day":
      return { every: 1, unit: "day", from };
    case "week":
      return { every: 1, unit: "week", from };
    case "workday":
      return { every: 1, unit: "week", from, days: [...WORKDAYS] };
    case "month":
      return { every: 1, unit: "month", from };
    case "custom":
      return null;
    default:
      return null;
  }
}

/** 规则对应的菜单项值（用来在下拉菜单里打勾）。 */
export function choiceOf(rule?: RepeatRule | null): RepeatChoice | null {
  if (!rule) return "none";
  if (rule.unit === "day" && rule.every === 1) return "day";
  if (rule.unit === "week" && rule.every === 1 && !rule.days) return "week";
  if (rule.unit === "week" && rule.every === 1 && sameDays(rule.days, WORKDAYS)) return "workday";
  if (rule.unit === "month" && rule.every === 1) return "month";
  return "custom";
}

function sameDays(a: number[] | undefined, b: number[]): boolean {
  if (!a || a.length !== b.length) return false;
  const sa = [...a].sort((x, y) => x - y);
  const sb = [...b].sort((x, y) => x - y);
  return sa.every((v, i) => v === sb[i]);
}

/** 按官方的说法写规则：每天 / 每周一、三 / 每月 27、28 号 / 每 2 周。 */
export function repeatLabel(rule?: RepeatRule | null): string {
  if (!rule) return zh ? "不重复" : "No repeat";
  const every = rule.every;
  const unit = rule.unit;
  if (unit === "day") {
    if (every === 1) return zh ? "每天" : "Every day";
    return zh ? `每 ${every} 天` : `Every ${every} days`;
  }
  if (unit === "week") {
    const days = rule.days;
    if (days && days.length) {
      // 官方的写法：周一到周五是「每个工作日」（带 legal 的是「每个法定工作日」），
      // 其余按选中的日子写，如「每周一、三」
      if (rule.legal) return zh ? "每个法定工作日" : "Every legal workday";
      if (every === 1 && sameDays(days, WORKDAYS)) return zh ? "每个工作日" : "Every weekday";
      const names = days.map((d) => WEEKDAYS.find((w) => w.value === d)?.label ?? String(d)).join(zh ? "、" : ", ");
      const prefix = every === 1 ? (zh ? "每周" : "Every week") : zh ? `每 ${every} 周` : `Every ${every} weeks`;
      return `${prefix}${names}`;
    }
    if (every === 1) return zh ? "每周" : "Every week";
    return zh ? `每 ${every} 周` : `Every ${every} weeks`;
  }
  if (unit === "month") {
    const days = rule.days;
    if (days && days.length) {
      const nums = [...days].sort((a, b) => a - b).join(zh ? "、" : ", ");
      const prefix = every === 1 ? (zh ? "每月" : "Every month") : zh ? `每 ${every} 个月` : `Every ${every} months`;
      return `${prefix} ${nums}`;
    }
    if (every === 1) return zh ? "每月" : "Every month";
    return zh ? `每 ${every} 个月` : `Every ${every} months`;
  }
  return zh ? "自定义" : "Custom";
}

/** 重复的「下一次从」：按截止日期算 / 按完成那天算。 */
export function fromLabel(from?: RepeatRule["from"]): string {
  return from === "done" ? (zh ? "完成那天算" : "From completion") : zh ? "截止日期算" : "From due date";
}

/**
 * 打开重复菜单（宿主原生的下拉菜单），返回选中的规则。
 *  - 返回 null：选的是「不重复」（清掉重复）
 *  - 返回 undefined：用户取消，什么都没改
 * 「自定义」会再打开插件自己的 repeat 对话框，把它的结果带回来。
 */
export async function pickRepeat(
  at: Element,
  current?: RepeatRule | null,
): Promise<RepeatRule | null | undefined> {
  const options = repeatOptions();
  let picked: string | null = null;
  try {
    picked = await nt.ui.choose(options, { at, value: choiceOf(current) ?? undefined });
  } catch {
    return undefined;
  }
  if (!picked) return undefined;
  if (picked === "custom") {
    let result: unknown = null;
    try {
      result = await nt.ui.dialog("repeat", { title: zh ? "重复" : "Repeat", args: { repeat: current ?? null } });
    } catch {
      return undefined;
    }
    if (!result || typeof result !== "object" || Array.isArray(result)) return undefined;
    return result as RepeatRule;
  }
  return repeatFromChoice(picked as RepeatChoice, current);
}
