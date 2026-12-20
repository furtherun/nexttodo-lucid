import "./dialog-base.css";
import "./dialog-repeat.css";
import { zh, iconEl } from "./core";
import { WEEKDAYS, type RepeatRule } from "./repeat";

/* ============================================================
 * 「重复」对话框（plugin.json dialogs: repeat）
 *  - 由宿主 nt.ui.dialog 盖在整个窗口上，标题栏与遮罩都是宿主的
 *  - 字段与官方「重复」的附属设置一一对应：
 *      频率（每 N 天 / 周 / 个月）、周几（按周）、几号（按月）、
 *      下一次从（截止日期算 / 完成那天算）、重复到
 *  - 宿主没有开放「打开原生重复配置」的接口，所以这里自绘；
 *    写回的仍是官方的 repeat 结构，应用里显示与原生一致。
 *  - 打开时 args 带当前规则（{ repeat }），关闭时 close(规则) 或 close(null) 取消。
 * ============================================================ */

document.documentElement.classList.add("dlg-page");

function readArgs(): RepeatRule | null {
  const raw = nt.context?.args;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = (raw as Record<string, unknown>).repeat;
  if (!r || typeof r !== "object" || Array.isArray(r)) return null;
  const o = r as Record<string, unknown>;
  const unit = o.unit;
  if (unit !== "day" && unit !== "week" && unit !== "month") return null;
  const every = Number(o.every);
  if (!Number.isFinite(every) || every < 1) return null;
  const from = o.from === "done" ? "done" : "due";
  const out: RepeatRule = {
    every: Math.min(365, Math.max(1, Math.round(every))),
    unit,
    from,
  };
  if (Array.isArray(o.days)) {
    const days = o.days.filter((d): d is number => typeof d === "number" && Number.isFinite(d));
    if (days.length) out.days = days;
  }
  if (o.legal === true) out.legal = true;
  if (typeof o.until === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.until)) out.until = o.until;
  return out;
}

const app = document.querySelector<HTMLElement>("#app")!;
app.className = "dlg dlg-repeat";

/* ---- 状态 ---- */

let every = 1;
let unit: "day" | "week" | "month" = "day";
let from: "due" | "done" = "due";
let days: number[] = [];
let until = "";

const initial = readArgs();
if (initial) {
  every = initial.every;
  unit = initial.unit;
  from = initial.from;
  days = initial.days ? [...initial.days] : [];
  until = initial.until ?? "";
} else {
  // 默认：每 1 天，按截止日期算
  every = 1;
  unit = "day";
}

/* ---- 渲染 ---- */

function card(): HTMLElement {
  const c = document.createElement("div");
  c.className = "rp-card";
  return c;
}

function row(label: string, control: HTMLElement): HTMLElement {
  const r = document.createElement("div");
  r.className = "rp-row";
  const l = document.createElement("span");
  l.className = "rp-label";
  l.textContent = label;
  r.append(l, control);
  return r;
}

/** 频率：每 N [天|周|个月] */
function frequencyCard(): HTMLElement {
  const c = card();

  const num = document.createElement("input");
  num.className = "rp-num";
  num.type = "number";
  num.min = "1";
  num.max = "365";
  num.value = String(every);
  num.setAttribute("aria-label", zh ? "几" : "Every");
  num.addEventListener("change", () => {
    const v = Math.round(Number(num.value));
    every = Number.isFinite(v) ? Math.min(365, Math.max(1, v)) : 1;
    num.value = String(every);
  });

  const units = document.createElement("div");
  units.className = "rp-unit";
  const defs: { value: "day" | "week" | "month"; label: string }[] = [
    { value: "day", label: zh ? "天" : "day" },
    { value: "week", label: zh ? "周" : "week" },
    { value: "month", label: zh ? "个月" : "mo" },
  ];
  for (const d of defs) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = d.label;
    b.classList.toggle("on", unit === d.value);
    b.addEventListener("click", () => {
      unit = d.value;
      // 单位换了，旧的周几/几号不再适用
      if (unit === "day") days = [];
      void redraw();
    });
    units.append(b);
  }

  const left = document.createElement("div");
  left.className = "rp-freq";
  const pre = document.createElement("span");
  pre.className = "rp-label";
  pre.textContent = zh ? "每" : "Every";
  left.append(pre, num);

  // 频率一行：左边是「每 N」，右边是天/周/个月
  c.append(row(zh ? "频率" : "Frequency", left));
  const unitRow = document.createElement("div");
  unitRow.className = "rp-row";
  const unitLabel = document.createElement("span");
  unitLabel.className = "rp-label";
  unitLabel.textContent = zh ? "单位" : "Unit";
  unitRow.append(unitLabel, units);
  c.append(unitRow);
  return c;
}

/** 按周时的「周几」 */
function weekdayCard(): HTMLElement {
  const c = card();
  const wrap = document.createElement("div");
  wrap.className = "rp-days";
  for (const w of WEEKDAYS) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = w.label;
    b.setAttribute("aria-label", zh ? `周${w.label}` : `Day ${w.value}`);
    b.classList.toggle("on", days.includes(w.value));
    b.addEventListener("click", () => {
      if (days.includes(w.value)) {
        // 最后一个不能关掉（官方同）
        if (days.length <= 1) return;
        days = days.filter((d) => d !== w.value);
      } else {
        days = [...days, w.value].sort((a, b2) => a - b2);
      }
      void redraw();
    });
    wrap.append(b);
  }
  c.append(wrap);
  const note = document.createElement("p");
  note.className = "rp-note";
  note.textContent = zh
    ? "不选就是截止日期那天是周几，和每周一次一样。"
    : "Without weekdays it is the weekday of the due date, same as every week.";
  c.append(note);
  return c;
}

/** 按月时的「几号」 */
function monthDayCard(): HTMLElement {
  const c = card();
  const wrap = document.createElement("div");
  wrap.className = "rp-days rp-days-month";
  for (let d = 1; d <= 31; d++) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = String(d);
    b.setAttribute("aria-label", zh ? `${d} 号` : `Day ${d}`);
    b.classList.toggle("on", days.includes(d));
    b.addEventListener("click", () => {
      if (days.includes(d)) {
        if (days.length <= 1) return;
        days = days.filter((x) => x !== d);
      } else {
        days = [...days, d].sort((a, b2) => a - b2);
      }
      void redraw();
    });
    wrap.append(b);
  }
  c.append(wrap);
  const note = document.createElement("p");
  note.className = "rp-note";
  note.textContent = zh
    ? "不选就是截止日期那天是几号，和每月一次一样。"
    : "Without days it is the day of the month of the due date, same as every month.";
  c.append(note);
  return c;
}

/** 下一次从：截止日期算 / 完成那天算 */
function fromCard(): HTMLElement {
  const c = card();
  const group = document.createElement("div");
  group.className = "rp-unit";
  const defs: { value: "due" | "done"; label: string }[] = [
    { value: "due", label: zh ? "截止日期算" : "Due date" },
    { value: "done", label: zh ? "完成那天算" : "Completion" },
  ];
  for (const d of defs) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = d.label;
    b.classList.toggle("on", from === d.value);
    b.addEventListener("click", () => {
      from = d.value;
      void redraw();
    });
    group.append(b);
  }
  c.append(row(zh ? "下一次从" : "Next from", group));
  return c;
}

/** 重复到：日期或永不结束 */
function untilCard(): HTMLElement {
  const c = card();
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "dlg-btn ghost";
  btn.style.minHeight = "34px";
  btn.style.padding = "0 14px";
  btn.textContent = until ? until : zh ? "永不结束" : "Never";
  btn.addEventListener("click", async () => {
    let picked: string | null = null;
    try {
      picked = await nt.ui.pickDate();
    } catch {
      return;
    }
    if (!picked) return;
    until = picked;
    void redraw();
  });

  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "dlg-btn ghost";
  clear.style.minHeight = "34px";
  clear.style.padding = "0 14px";
  clear.textContent = zh ? "永不结束" : "Never";
  clear.hidden = !until;
  clear.addEventListener("click", () => {
    until = "";
    void redraw();
  });

  const box = document.createElement("div");
  box.className = "rp-unit";
  box.append(btn, clear);
  c.append(row(zh ? "重复到" : "Repeat until", box));
  return c;
}

async function redraw(): Promise<void> {
  const body = document.createElement("div");
  body.style.display = "flex";
  body.style.flexDirection = "column";
  body.style.gap = "10px";
  body.append(frequencyCard());
  if (unit === "week") body.append(weekdayCard());
  if (unit === "month") body.append(monthDayCard());
  body.append(fromCard());
  body.append(untilCard());

  const actions = document.createElement("div");
  actions.className = "dlg-actions";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.className = "dlg-btn ghost";
  cancel.textContent = zh ? "取消" : "Cancel";
  cancel.addEventListener("click", () => void close(null));
  const save = document.createElement("button");
  save.type = "button";
  save.className = "dlg-btn";
  save.textContent = zh ? "保存" : "Save";
  save.append(iconEl("check", 18));
  save.addEventListener("click", () => void close(buildRule()));
  actions.append(cancel, save);

  body.append(actions);
  app.replaceChildren(body);
}

/** 组装官方结构的规则。 */
function buildRule(): RepeatRule {
  const rule: RepeatRule = { every, unit, from };
  if (unit === "week" && days.length) rule.days = [...days].sort((a, b) => a - b);
  if (unit === "month" && days.length) rule.days = [...days].sort((a, b) => a - b);
  if (until) rule.until = until;
  return rule;
}

async function close(result: RepeatRule | null): Promise<void> {
  try {
    await nt.ui.close(result);
  } catch {
    /* 对话框已被关掉 */
  }
}

void redraw();
