import "./panel-quick.css";
import type { Task } from "@nexttodo/plugin";
import {
  zh,
  iconEl,
  dateStr,
  addDays,
  todayStr,
  shortDate,
  tagsOf,
  FLAG_TAG,
  isDone,
  nextHourTime,
} from "./core";
import { pickTags } from "./tag-picker";
import { pickFolder } from "./folder-picker";
import { pickRepeat, repeatLabel, type RepeatRule } from "./repeat";

/* ============================================================
 * 快捷修改：事项详情面板（at: detail）里的芯片。
 *  - 读 nt.context.task 找当前事项，改完用 nt.apply 写回
 *  - 日期/时间用宿主原生选择器，标签/列表复用插件已有的宿主对话框
 *  - data / context 事件重绘；内容高度变化时回调（面板据此上报高度）
 * ========================================================== */

export type QuickEditOpts = {
  /** 内容高度变化时回调（面板用它告诉宿主撑多高）。 */
  onHeight?: (height: number) => void;
};

type WriteOp = Record<string, unknown>;

/* ---------- 快捷日期菜单（与快捷添加同一组选项） ---------- */

function nextDow(base: Date, dow: number): Date {
  return addDays(base, (dow - base.getDay() + 7) % 7);
}
function quickDateOptions(now: Date) {
  const sat = nextDow(now, 6);
  let mon = nextDow(now, 1);
  if (mon.getTime() === now.getTime()) mon = addDays(now, 7);
  const label = (name: string, d: Date) => {
    const md = zh ? `${d.getMonth() + 1}月${d.getDate()}日` : `${d.getMonth() + 1}/${d.getDate()}`;
    const wd = zh ? "周" + "日一二三四五六"[d.getDay()] : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()];
    return `${name} · ${md} ${wd}`;
  };
  return [
    { value: "today", label: label(zh ? "今天" : "Today", now) },
    { value: "tomorrow", label: label(zh ? "明天" : "Tomorrow", addDays(now, 1)) },
    { value: "weekend", label: label(zh ? "本周末" : "This weekend", sat) },
    { value: "nextMonday", label: label(zh ? "下周一" : "Next Monday", mon) },
    { value: "weekLater", label: label(zh ? "一周后" : "In a week", addDays(now, 7)) },
    { value: "pick", label: zh ? "🗓 选择日期…" : "🗓 Pick a date…" },
    { value: "clear", label: zh ? "✕ 不设日期" : "✕ No date" },
  ];
}
function resolveQuick(value: string, now: Date): string {
  const sat = nextDow(now, 6);
  let mon = nextDow(now, 1);
  if (mon.getTime() === now.getTime()) mon = addDays(now, 7);
  const map: Record<string, string> = {
    today: dateStr(now),
    tomorrow: dateStr(addDays(now, 1)),
    weekend: dateStr(sat),
    nextMonday: dateStr(mon),
    weekLater: dateStr(addDays(now, 7)),
  };
  return map[value] ?? "";
}

/* ---------- 小组件 ---------- */

function chip(icon: string, text: string, title: string, unset = false): { node: HTMLButtonElement; label: HTMLElement } {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pq-chip" + (unset ? " unset" : "");
  b.title = title;
  b.setAttribute("aria-label", title);
  b.append(iconEl(icon, 15));
  const label = document.createElement("span");
  label.textContent = text;
  b.append(label);
  return { node: b, label };
}

function tool(icon: string, title: string, on: boolean, done = false): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "pq-tool" + (on ? " on" : "") + (done ? " done" : "");
  b.title = title;
  b.setAttribute("aria-label", title);
  b.setAttribute("aria-pressed", String(on));
  b.append(iconEl(icon, 19));
  return b;
}

/** 重复规则的按钮文案：没设就是「重复任务」，设了就写清楚当前规则。 */
function repeatTitle(repeat?: RepeatRule | null): string {
  if (!repeat) return zh ? "重复任务" : "Repeat";
  return zh ? `重复任务：${repeatLabel(repeat)}` : `Repeat: ${repeatLabel(repeat)}`;
}

/* ---------- 挂载 ---------- */

export function mountQuickEdit(container: HTMLElement, opts: QuickEditOpts = {}): void {
  let taskId = nt.context.task ?? "";
  let busy = false;
  let pending = false;

  const report = () => {
    try {
      opts.onHeight?.(Math.ceil(document.documentElement.scrollHeight) + 2);
    } catch {
      /* ignore */
    }
  };

  async function currentTask(): Promise<Task | null> {
    if (!taskId) return null;
    const data = await nt.data();
    return data.tasks.find((t) => t.id === taskId) ?? null;
  }

  /** 改动写回当前事项；写入期间忽略新的重绘请求，结束后补一次。 */
  async function apply(ops: WriteOp[]): Promise<void> {
    if (busy || !ops.length) return;
    busy = true;
    try {
      await nt.apply(ops as never);
    } catch {
      try {
        await nt.ui.toast(zh ? "操作失败，请重试" : "Could not do that");
      } catch {
        /* ignore */
      }
    } finally {
      busy = false;
      if (pending) {
        pending = false;
        void render();
      }
    }
  }

  /** 只改 due 里的个别字段，保留 time / reminders / repeat 等原值。 */
  function duePatch(t: Task, patch: Record<string, unknown>): Record<string, unknown> {
    const due: Record<string, unknown> = { ...(t.due ?? {}) };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined) delete due[k];
      else due[k] = v;
    }
    return due;
  }

  /** 改 due 前确保有日期：没设日期时补今天（时间/提醒需要有日期）。 */
  function dueWithDate(t: Task, patch: Record<string, unknown>): Record<string, unknown> {
    return duePatch(t, { date: t.due?.date ?? todayStr(), ...patch });
  }

  async function render(): Promise<void> {
    if (busy) {
      pending = true;
      return;
    }
    const t = await currentTask();
    if (nt.context.task && nt.context.task !== taskId) taskId = nt.context.task;
    if (!t) {
      const empty = document.createElement("div");
      empty.className = "pq-empty";
      empty.textContent = zh ? "在详情里打开一个事项后，可在这里快捷修改。" : "Open a task's details to edit it here.";
      container.replaceChildren(empty);
      report();
      return;
    }

    const wrap = document.createElement("div");
    wrap.className = "pq";

    // 标明这块快捷配置来自哪个插件（详情面板里没有标题栏，全靠这行小字）
    const head = document.createElement("div");
    head.className = "pq-head";
    head.append(iconEl("sparkles", 13), document.createTextNode(zh ? "尽览 · 快捷修改" : "Lucid · Quick edit"));

    const chips = document.createElement("div");
    chips.className = "pq-chips";

    // 日期
    const dateText = t.due?.date ? shortDate(t.due.date) : zh ? "日期" : "Date";
    const d = chip("calendar", dateText, zh ? "修改日期" : "Change date", !t.due?.date);
    d.node.addEventListener("click", async () => {
      const base = new Date();
      let choice: string | null = null;
      try {
        choice = await nt.ui.choose(quickDateOptions(base), { at: d.node });
      } catch {
        return;
      }
      if (!choice) return;
      if (choice === "clear") {
        await apply([{ op: "task.update", id: t.id, due: null }]);
        return;
      }
      if (choice === "pick") {
        try {
          const picked = await nt.ui.pickDate();
          if (picked) await apply([{ op: "task.update", id: t.id, due: dueWithDate(t, { date: picked }) }]);
        } catch {
          /* 取消 */
        }
        return;
      }
      const date = resolveQuick(choice, base);
      if (date) await apply([{ op: "task.update", id: t.id, due: dueWithDate(t, { date }) }]);
    });

    // 时间
    const timeText = t.due?.time ?? (zh ? "时间" : "Time");
    const tm = chip("clock", timeText, zh ? "修改时间" : "Change time", !t.due?.time);
    tm.node.addEventListener("click", async () => {
      try {
        const picked = await nt.ui.pickTime({ at: tm.node, value: t.due?.time ?? "", optional: true });
        if (picked === null) return; // 取消
        await apply([{ op: "task.update", id: t.id, due: dueWithDate(t, { time: picked || undefined }) }]);
      } catch {
        /* 选择器没打开 */
      }
    });

    // 列表
    const data = await nt.data();
    const folder = data.folders.find((f) => f.id === t.folder_id);
    const folderText = folder?.name ?? (zh ? "根目录" : "Top level");
    const fd = chip("folder", folderText, zh ? "移动到列表" : "Move to a list", !t.folder_id);
    fd.node.addEventListener("click", async () => {
      const picked = await pickFolder(t.folder_id ?? "");
      if (picked) await apply([{ op: "task.update", id: t.id, folder_id: picked.folderId || null }]);
    });

    // 标签
    const tags = tagsOf(t);
    const tagsText = tags.length ? tags.map((x) => `#${x}`).join(" ") : zh ? "标签" : "Tags";
    const tg = chip("tag", tagsText, zh ? "选择标签" : "Choose tags", !tags.length);
    tg.node.addEventListener("click", async () => {
      const next = await pickTags(tags);
      if (next) await apply([{ op: "task.update", id: t.id, tags: next }]);
    });

    chips.append(d.node, tm.node, fd.node, tg.node);

    const tools = document.createElement("div");
    tools.className = "pq-tools";

    // 到期提醒：切 due.reminders（进「紧急」用的就是它）
    // 没设时间时点开自动补「下一个整点」——提醒得有个具体时刻才会响
    const reminderOn = Boolean(t.due?.reminders?.length);
    const rem = tool("timer", zh ? "到期提醒（进入紧急）" : "Remind at due time", reminderOn);
    rem.addEventListener("click", () => {
      if (reminderOn) {
        // 关掉：只去掉提醒，日期时间留着（可能是用户自己设的）
        void apply([{ op: "task.update", id: t.id, due: duePatch(t, { reminders: [] }) }]);
        return;
      }
      const patch: Record<string, unknown> = { reminders: [{ before: 0 }] };
      if (!t.due?.time) {
        const nh = nextHourTime(t.due?.date);
        patch.time = nh.time;
        if (nh.date !== t.due?.date) patch.date = nh.date;
      }
      void apply([{ op: "task.update", id: t.id, due: duePatch(t, patch) }]);
    });

    // 旗标：切 FLAG_TAG
    const flagOn = tags.includes(FLAG_TAG);
    const flag = tool("flag", zh ? "旗标" : "Flag", flagOn);
    flag.addEventListener("click", () => {
      const next = flagOn ? tags.filter((x) => x !== FLAG_TAG) : [...tags, FLAG_TAG];
      void apply([{ op: "task.update", id: t.id, tags: next }]);
    });

    // 重复：点开宿主原生菜单选规则（每天/每周/每个工作日/每月/自定义），与行内编辑区同一套
    const repeat = t.due?.repeat;
    const rp = tool("refresh-cw", repeatTitle(repeat), Boolean(repeat));
    rp.addEventListener("click", async () => {
      if (isDone(t)) {
        try {
          await nt.ui.toast(zh ? "已完成的事项不能设重复，先重新打开" : "A completed task can't repeat — reopen it first");
        } catch {
          /* ignore */
        }
        return;
      }
      const picked = await pickRepeat(rp, repeat);
      if (picked === undefined) return; // 用户取消
      const patch: Record<string, unknown> = { repeat: picked ?? undefined };
      if (picked && !t.due?.date) patch.date = todayStr(); // 重复要有截止日期
      void apply([{ op: "task.update", id: t.id, due: duePatch(t, patch) }]);
    });

    tools.append(rem, flag, rp);
    wrap.append(head, chips, tools);
    container.replaceChildren(wrap);
    report();
  }

  nt.on("data", () => void render());
  nt.on("context", () => {
    if (nt.context.task && nt.context.task !== taskId) {
      taskId = nt.context.task;
      void render();
    }
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => void render(), { once: true });
  else void render();
  new ResizeObserver(() => report()).observe(document.documentElement);
}
