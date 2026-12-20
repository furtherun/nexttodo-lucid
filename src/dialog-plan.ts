import "./dialog-base.css";
import "./dialog-plan.css";
import type { Task } from "@nexttodo/plugin";
import { zh, iconEl, isOpen, emptyEl, todayStr, shortDate, tagsOf, dateStr, addDays } from "./core";

/* ============================================================
 * 「规划今天 / 规划」对话框（plugin.json dialogs: plan-today）
 *  - 由宿主 nt.ui.dialog 盖在整个窗口上（手机上是底部面板，可下滑收起），标题栏与遮罩都是宿主的
 *  - scope=today：列出还没设日期的未完成事项，按添加时间从新到旧；快捷键是「放到今天」
 *  - scope=plan ：同一批待规划事项，但快捷键是「放到明天」，用在计划页往前排
 *  - 每行三个快捷键：排到某天 / 选个日期 / 直接标记完成
 * ========================================================== */

document.documentElement.classList.add("dlg-page");

function readScope(): "today" | "plan" {
  const raw = nt.context?.args;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "today";
  return (raw as Record<string, unknown>).scope === "plan" ? "plan" : "today";
}

const scope = readScope();

const app = document.querySelector<HTMLElement>("#app")!;
app.className = "dlg dlg-dayplan";

const noteEl = document.createElement("p");
noteEl.className = "dayplan-note";
noteEl.textContent =
  scope === "today"
    ? zh
      ? "还没设日期的事项，按添加时间从新到旧排列"
      : "Tasks without a date, newest first"
    : zh
      ? "还没设日期的事项，往后排进计划里"
      : "Tasks without a date — give them a place in the plan";

const bodyEl = document.createElement("div");
bodyEl.className = "dayplan-body";

app.append(noteEl, bodyEl);

function createdLabel(t: Task): string {
  const at = t.created_at;
  if (typeof at !== "number" || !Number.isFinite(at)) return "";
  const d = new Date(at);
  return zh ? `${d.getMonth() + 1}月${d.getDate()}日添加` : `Added ${d.getMonth() + 1}/${d.getDate()}`;
}

async function toastError(): Promise<void> {
  try {
    await nt.ui.toast(zh ? "操作失败，请重试" : "Could not do that");
  } catch {
    /* ignore */
  }
}

/** 把事项排到某一天（保留原有时间）。 */
async function schedule(t: Task, date: string): Promise<void> {
  try {
    const due: Record<string, unknown> = { ...(t.due ?? {}), date };
    await nt.apply([{ op: "task.update", id: t.id, due } as never]);
    void nt.ui.toast(
      date === todayStr()
        ? zh
          ? "已放到今天"
          : "Added to Today"
        : zh
          ? `已排到 ${shortDate(date)}`
          : `Scheduled for ${shortDate(date)}`,
    );
  } catch {
    await toastError();
  }
}

async function complete(t: Task): Promise<void> {
  try {
    await nt.apply([{ op: "task.update", id: t.id, done: true, today: todayStr() } as never]);
    void nt.ui.toast(zh ? "已完成" : "Completed");
  } catch {
    await toastError();
  }
}

function quickBtn(icon: string, label: string, short: string, cls: string, run: () => Promise<void>): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `dayplan-act ${cls}`;
  b.title = label;
  b.setAttribute("aria-label", label);
  b.append(iconEl(icon, 18));
  const s = document.createElement("span");
  s.textContent = short;
  b.append(s);
  b.addEventListener("click", async () => {
    if (b.disabled) return;
    b.disabled = true;
    try {
      await run();
    } finally {
      if (b.isConnected) b.disabled = false;
    }
  });
  return b;
}

function planRow(t: Task, folderName: string): HTMLElement {
  const row = document.createElement("div");
  row.className = "dayplan-row";
  row.dataset.taskId = t.id;

  const info = document.createElement("div");
  info.className = "dayplan-info";
  const title = document.createElement("div");
  title.className = "dayplan-title";
  title.textContent = t.title;
  info.append(title);

  const meta = document.createElement("div");
  meta.className = "dayplan-meta";
  const created = createdLabel(t);
  if (created) {
    const c = document.createElement("span");
    c.className = "dayplan-created";
    c.textContent = created;
    meta.append(c);
  }
  if (folderName) {
    const f = document.createElement("span");
    f.className = "row-folder";
    f.textContent = folderName;
    meta.append(f);
  }
  for (const tag of tagsOf(t)) {
    const tg = document.createElement("span");
    tg.className = "row-tag";
    tg.textContent = `#${tag}`;
    meta.append(tg);
  }
  if (meta.childElementCount) info.append(meta);

  const acts = document.createElement("div");
  acts.className = "dayplan-acts";
  // 第一个快捷键随场景变：今天页是「放到今天」，计划页是「放到明天」（往前排进计划）
  const firstLabel = scope === "today" ? zh ? "放到今天" : "Move to Today" : zh ? "放到明天" : "Move to Tomorrow";
  const firstShort = scope === "today" ? zh ? "今天" : "Today" : zh ? "明天" : "Tomorrow";
  const firstDate = scope === "today" ? todayStr() : dateStr(addDays(new Date(), 1));
  acts.append(
    quickBtn("sun", firstLabel, firstShort, "act-today", () => schedule(t, firstDate)),
    quickBtn("calendar", zh ? "选个日期" : "Pick a date", zh ? "选日期" : "Date", "act-date", async () => {
      let picked: string | null = null;
      try {
        picked = await nt.ui.pickDate();
      } catch {
        return;
      }
      if (!picked) return;
      await schedule(t, picked);
    }),
    quickBtn("circle-check", zh ? "标记完成" : "Mark as done", zh ? "完成" : "Done", "act-complete", () =>
      complete(t),
    ),
  );

  row.append(info, acts);
  return row;
}

async function renderList(): Promise<void> {
  let data: { tasks: Task[]; folders: { id: string; name: string }[] };
  try {
    data = await nt.data();
  } catch {
    return;
  }
  const { tasks, folders } = data;
  const undated = tasks
    .filter((t) => isOpen(t) && !t.due?.date)
    .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0) || (a.id < b.id ? 1 : -1));
  const folderNames = new Map(folders.map((f) => [f.id, f.name]));
  if (!undated.length) {
    bodyEl.replaceChildren(
      emptyEl(
        "sun",
        zh ? "没有待规划的事项" : "Nothing to plan",
        zh ? "添加事项时先不设日期，就会出现在这里" : "Tasks added without a date appear here",
      ),
    );
    return;
  }
  const list = document.createElement("div");
  list.className = "dayplan-list";
  for (const t of undated) {
    list.append(planRow(t, t.folder_id ? folderNames.get(t.folder_id) ?? "" : ""));
  }
  bodyEl.replaceChildren(list);
}

void renderList();
// 事项有变动（排期、完成，或在别处改动）时刷新列表
nt.on("data", () => {
  void renderList();
});
