import { zh, iconEl, createTask, shortDate, todayStr, dateStr, addDays, nextHourTime, FLAG_TAG, ROOT_FOLDER_LABEL } from "./core";
import { pickRepeat, repeatLabel, type RepeatRule } from "./repeat";
import { pickTags } from "./tag-picker";
import { pickFolder } from "./folder-picker";

/* ============================================================
 * 行内编辑区：圆形勾选框 + 输入框 + 可点的日期/时间/列表/标签芯片 + 工具行 + AI 识别
 * ========================================================== */

/** 标题字段的上限（与应用一致）：超出的字放进描述，不截断用户写的内容。 */
const MAX_TITLE = 200;
/** 换行并成空格（应用对标题的处理）：粘贴的多行文字仍保存为一行标题。 */
const oneLine = (s: string): string => s.replace(/\s+/g, (blank) => (/\r|\n/.test(blank) ? " " : blank));

/** 官方快速添加的「添加」是个纯上箭头（ArrowUp），插件 nt-icon 白名单里没有，自绘同款形状/线宽。 */
function arrowUpIcon(): SVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2.2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  for (const d of ["M12 19V5", "m5 12 7-7 7 7"]) {
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", d);
    svg.append(path);
  }
  return svg;
}

/** 星期几的短名（中文：周一…周日；英文：Mon…Sun）。 */
function dowName(d: Date): string {
  const zhNames = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const enNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return (zh ? zhNames : enNames)[d.getDay()] ?? "";
}

/** 日期芯片的快捷选项（相对 base 这一天），label 里带上具体日期和星期几。 */
function quickDateOptions(now: Date) {
  const sat = nextDow(now, 6);
  let mon = nextDow(now, 1);
  if (mon.getTime() === now.getTime()) mon = addDays(now, 7); // 今天就是周一，取下一个周一
  const withDate = (name: string, d: Date) => {
    const md = zh ? `${d.getMonth() + 1}月${d.getDate()}日` : `${d.getMonth() + 1}/${d.getDate()}`;
    return `${name} · ${md} ${dowName(d)}`;
  };
  return [
    { value: "today", label: withDate(zh ? "今天" : "Today", now) },
    { value: "tomorrow", label: withDate(zh ? "明天" : "Tomorrow", addDays(now, 1)) },
    { value: "weekend", label: withDate(zh ? "本周末" : "This weekend", sat) },
    { value: "nextMonday", label: withDate(zh ? "下周一" : "Next Monday", mon) },
    { value: "weekLater", label: withDate(zh ? "一周后" : "In a week", addDays(now, 7)) },
    { value: "pick", label: zh ? "🗓 选择日期…" : "🗓 Pick a date…" },
    { value: "clear", label: zh ? "✕ 不设日期" : "✕ No date" },
  ];
}

/** 快捷日期：下一个周六（今天就是周六算今天），下周一（今天就是周一算 7 天后）。 */
function nextDow(base: Date, dow: number): Date {
  const d = addDays(base, (dow - base.getDay() + 7) % 7);
  return d;
}

function quickDate(value: string, now: Date): string {
  const sat = nextDow(now, 6);
  let mon = nextDow(now, 1);
  if (mon.getTime() === now.getTime()) mon = addDays(now, 7); // 今天就是周一，取下一个周一
  const map: Record<string, string> = {
    today: dateStr(now),
    tomorrow: dateStr(addDays(now, 1)),
    weekend: dateStr(sat),
    nextMonday: dateStr(mon),
    weekLater: dateStr(addDays(now, 7)),
  };
  return map[value] ?? "";
}

export type ComposerOpts = {
  /** 本次渲染里唯一，用来恢复焦点、跨重绘保留草稿。 */
  key: string;
  /** 默认日期；不传则日期芯片显示“不设日期”，点芯片或设提醒/时间时再补上。 */
  date?: string;
  /** 默认时间；今天页填该段默认时间，计划/快捷添加不传（默认不带时间，仍可点时钟设置）。 */
  time?: string;
  folderId?: string;
  /** 默认标签。 */
  tags?: string[];
  /** 快捷添加预设：加旗标标签（进旗标板块）。 */
  flag?: boolean;
  /** 快捷添加预设：到期提醒（进紧急板块）。 */
  reminder?: boolean;
  editing?: boolean;
  /** 输入框里的提示文字；传空字符串则不显示（今天 / 计划页的虚圈后面留白）。 */
  placeholder?: string;
  /** 始终展开日期/时间/工具行（底部快捷添加面板用：不会因为失焦而收起）。 */
  alwaysOpen?: boolean;
  onAdded: () => void | Promise<void>;
};

type ToolKey = "reminder" | "flag" | "repeat";

export type Composer = {
  node: HTMLElement;
  input: HTMLTextAreaElement;
  focus: (quiet?: boolean, keepSelection?: boolean) => void;
  blur: () => void;
  setEditing: (on: boolean) => void;
};

/** 本次渲染里的编辑区（按 key 找回，重绘后恢复焦点）。 */
const composers = new Map<string, Composer>();
/** 当前正在编辑的编辑区 key；重绘后把焦点还回去。 */
let activeKey: string | null = null;
/** 未提交的草稿，重绘不丢字。 */
const drafts = new Map<string, string>();
/** 每个编辑区记住的光标位置：重绘后原位恢复，不把光标甩到开头/结尾。 */
const selections = new Map<string, { start: number; end: number }>();

export function isEditing(key: string): boolean {
  return activeKey === key || drafts.has(key);
}
export function clearActiveComposer(): void {
  activeKey = null;
}
/** 开始画一个新视图前调用：旧节点作废，先把正在输入的光标位置记下来。 */
export function beginRender(): void {
  if (activeKey) {
    const old = composers.get(activeKey);
    if (old && document.activeElement === old.input) {
      const len = old.input.value.length;
      selections.set(activeKey, {
        start: old.input.selectionStart ?? len,
        end: old.input.selectionEnd ?? len,
      });
    }
  }
  composers.clear();
}
/** 重绘后把焦点和光标位置还给正在编辑的编辑区（不滚动页面）。 */
export function restoreComposerFocus(): void {
  if (!activeKey) return;
  composers.get(activeKey)?.focus(true, true);
}

export function makeComposer(opts: ComposerOpts): Composer {
  const key = opts.key;
  const pinned = Boolean(opts.alwaysOpen);
  const box = document.createElement("div");
  box.className = "composer" + (opts.editing || pinned ? " editing" : "");
  box.dataset.composer = key;

  /* ---- 第一行：圆形勾选框 + 输入框 + AI 识别 ---- */
  const row = document.createElement("div");
  row.className = "composer-row";
  // 虚线淡化的小圆圈（CSS 画，不是实线勾选圈）
  const check = document.createElement("span");
  check.className = "composer-check";

  const input = document.createElement("textarea");
  input.className = "composer-input";
  input.rows = 1;
  input.wrap = "soft";
  input.autocomplete = "off";
  input.enterKeyHint = "done";
  input.placeholder = opts.placeholder ?? (zh ? "添加事项" : "Add a task");
  input.setAttribute("aria-label", zh ? "添加事项" : "Add a task");
  input.value = drafts.get(key) ?? "";

  /** 内容变长时把输入框撑高，文字完整显示（对话框面板随内容高度自适应）。 */
  const fitInput = () => {
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  };

  const aiBtn = document.createElement("button");
  aiBtn.type = "button";
  aiBtn.className = "composer-ai";
  aiBtn.title = zh ? "AI 识别：自动填写日期、时间、列表和标签" : "Let AI fill in date, time, list and tags";
  aiBtn.setAttribute("aria-label", zh ? "AI 识别" : "Fill in with AI");
  aiBtn.append(iconEl("sparkles", 16));

  // 「加入列表」提交按钮：和回车一样，点它直接把这一条加进去（不用再去找回车）
  const sendBtn = document.createElement("button");
  sendBtn.type = "button";
  sendBtn.className = "composer-send";
  sendBtn.title = zh ? "加入列表" : "Add to list";
  sendBtn.setAttribute("aria-label", zh ? "加入列表" : "Add to list");
  sendBtn.append(arrowUpIcon());

  row.append(check, input, aiBtn, sendBtn);
  box.append(row);

  let date = opts.date ?? "";
  /** 日期是不是因为选了提醒 / 重复 / 时间才自动补的“今天”：关掉这些选项时跟着收回。 */
  let dateAuto = false;
  let time = opts.time ?? "";
  /** 时间是不是因为开了提醒才自动补的「下一个整点」：关掉提醒时跟着收回。 */
  let timeAuto = false;
  let reminder = Boolean(opts.reminder);
  /** 重复规则（官方 Repeat 结构）；null 是不重复。 */
  let repeat: RepeatRule | null = null;
  let folderId = opts.folderId ?? "";
  /** 没指定列表时实际落到的默认列表：应用“快速添加”固定到的文件夹，否则根目录（空串）。 */
  let defaultFolderId = folderId;
  let folderPicked = Boolean(opts.folderId);
  let tags: string[] = [...(opts.tags ?? [])];
  if (opts.flag && !tags.includes(FLAG_TAG)) tags.push(FLAG_TAG);
  const initialTags = [...tags];

  // 开着提醒进来的（像「紧急」板块的添加）：没设时间时也补「下一个整点」，提醒才有具体时刻
  if (reminder && !time) {
    const nh = nextHourTime(date || undefined);
    time = nh.time;
    timeAuto = true;
    if (!date) {
      date = nh.date;
      dateAuto = true;
    } else if (nh.date !== date) {
      date = nh.date;
      dateAuto = true;
    }
  }

  const tools = new Map<ToolKey, HTMLButtonElement>();
  let dateLabel: HTMLElement | null = null;
  let dateChip: HTMLButtonElement | null = null;
  let timeLabel: HTMLElement | null = null;
  let timeChip: HTMLButtonElement | null = null;
  let folderLabel: HTMLElement | null = null;
  let folderChip: HTMLButtonElement | null = null;
  let tagLabel: HTMLElement | null = null;
  let tagChip: HTMLButtonElement | null = null;

  /** 读取默认 / 所选列表的名称，显示在列表芯片上。没选列表时显示事项实际会落到的默认列表。 */
  const syncFolder = async (): Promise<void> => {
    if (!folderLabel || !folderChip) return;
    const id = folderId;
    if (!id) {
      folderLabel.textContent = ROOT_FOLDER_LABEL;
      folderChip.classList.add("unset");
      return;
    }
    let name = "";
    try {
      const { folders } = await nt.data();
      name = folders.find((f) => f.id === id)?.name ?? "";
    } catch {
      /* 读取失败时用通用文案 */
    }
    if (!folderLabel || folderId !== id) return;
    folderLabel.textContent = name || (zh ? "列表" : "List");
    folderChip.classList.toggle("unset", false);
  };

  /** 初始列表：外部指定优先；否则沿用应用设置里“快速添加”固定的文件夹，没有就用根目录。 */
  const initFolder = async (): Promise<void> => {
    if (!opts.folderId) {
      try {
        const { folders, prefs } = await nt.data();
        const fixed = prefs?.add_to?.folder;
        if (typeof fixed === "string" && folders.some((f) => f.id === fixed)) {
          defaultFolderId = fixed;
          if (!folderPicked) folderId = fixed;
        }
      } catch {
        /* 读不到设置就按根目录 */
      }
    }
    await syncFolder();
  };

  const syncTags = (): void => {
    if (tagLabel) {
      tagLabel.textContent = tags.length ? tags.map((t) => `#${t}`).join(" ") : zh ? "标签" : "Tags";
    }
    if (tagChip) {
      tagChip.classList.toggle("unset", tags.length === 0);
      tagChip.title = tags.length
        ? zh
          ? `已选标签：${tags.map((t) => "#" + t).join(" ")}`
          : `Tags: ${tags.map((t) => "#" + t).join(" ")}`
        : zh
          ? "选择或新建标签"
          : "Choose or create tags";
    }
  };

  const syncTools = () => {
    const set = (k: ToolKey, on: boolean) => {
      const b = tools.get(k);
      if (!b) return;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    };
    set("reminder", reminder);
    set("flag", tags.includes(FLAG_TAG));
    set("repeat", Boolean(repeat));
    // 重复按钮的提示写当前规则（每天 / 每周一、三 / 每月 15 号 …）
    const repBtn = tools.get("repeat");
    if (repBtn) {
      const title = repeat
        ? zh
          ? `重复任务：${repeatLabel(repeat)}`
          : `Repeat: ${repeatLabel(repeat)}`
        : zh
          ? "重复任务"
          : "Repeat";
      repBtn.title = title;
      repBtn.setAttribute("aria-label", title);
    }
    if (dateLabel) {
      // 未设日期只显示两个字「日期」，设了显示具体日期
      dateLabel.textContent = date ? shortDate(date) : zh ? "日期" : "Date";
    }
    if (dateChip) dateChip.classList.toggle("unset", !date);
    if (timeLabel) {
      // 未设时间只显示两个字「时间」，设了显示 HH:MM
      timeLabel.textContent = time || (zh ? "时间" : "Time");
    }
    if (timeChip) timeChip.classList.toggle("unset", !time);
    syncTags();
  };

  /* ---- 第二行（编辑时展开）：日期 / 时间 / 列表 / 标签芯片 + 工具（所有添加入口保持一致） ---- */
  const extra = document.createElement("div");
  extra.className = "composer-extra";

  const chips = document.createElement("div");
  chips.className = "composer-chips";

  dateChip = document.createElement("button");
  dateChip.type = "button";
  dateChip.className = "chip chip-date";
  dateChip.title = zh ? "修改日期" : "Change date";
  dateChip.setAttribute("aria-label", zh ? "修改日期" : "Change date");
  dateChip.append(iconEl("calendar", 15));
  dateLabel = document.createElement("span");
  dateChip.append(dateLabel);
  dateChip.addEventListener("click", async () => {
    // 点日期芯片先弹快捷日期菜单：今天/明天/本周末/下周一/一周后/选择日期/不设日期
    // 菜单文案与最终选中都用同一时刻，避免跨午夜时显示的日期和选中的日期差一天
    const base = new Date();
    let choice: string | null = null;
    try {
      choice = await nt.ui.choose(quickDateOptions(base), { at: dateChip });
    } catch {
      if (box.isConnected) focus(true);
      return;
    }
    if (!choice) {
      if (box.isConnected) focus(true);
      return;
    }
    if (choice === "clear") {
      date = "";
      dateAuto = false;
      syncTools();
      if (box.isConnected) focus(true);
      return;
    }
    if (choice === "pick") {
      // 进原来的日历表选择具体日期
      try {
        const picked = await nt.ui.pickDate();
        if (picked) {
          date = picked;
          dateAuto = false;
          syncTools();
        }
      } catch {
        /* 选择器没打开或取消：保持原日期 */
      }
      if (box.isConnected) focus(true);
      return;
    }
    date = quickDate(choice, base);
    dateAuto = false;
    syncTools();
    if (box.isConnected) focus(true);
  });

  // 时间芯片：自定义画（宿主 nt-time 未设时写死「不设时间」，这里要两个字「时间」+ 设了才高亮）
  timeChip = document.createElement("button");
  timeChip.type = "button";
  timeChip.className = "chip chip-time";
  timeChip.title = zh ? "修改时间" : "Change time";
  timeChip.setAttribute("aria-label", zh ? "修改时间" : "Change time");
  timeChip.append(iconEl("clock", 15));
  timeLabel = document.createElement("span");
  timeChip.append(timeLabel);
  timeChip.addEventListener("click", async () => {
    try {
      const picked = await nt.ui.pickTime({ at: timeChip, value: time, optional: true });
      if (picked === null) return; // 取消（值没变）
      time = picked; // 选了返回 HH:MM，选「不设时间」返回空串
      timeAuto = false; // 手动选的时间不再算「提醒自动补的」
      if (time && !date) {
        // 只选了时间、日期还是「日期」时，默认落到今天
        date = todayStr();
        dateAuto = true;
      } else if (!time && dateAuto && !reminder && !repeat) {
        // 日期只因选了时间才补上：清掉时间后一并收回
        date = "";
        dateAuto = false;
      }
      syncTools();
    } catch {
      /* 时间选择器没打开：保持不变 */
    }
    if (box.isConnected) focus(true);
  });

  // 列表芯片：自绘选择列表对话框（含根目录与底部的「添加清单」）
  folderChip = document.createElement("button");
  folderChip.type = "button";
  folderChip.className = "chip chip-folder";
  folderChip.title = zh ? "选择放入哪个列表" : "Choose a list";
  folderChip.setAttribute("aria-label", zh ? "选择列表" : "Choose a list");
  folderChip.setAttribute("aria-haspopup", "dialog");
  folderChip.append(iconEl("folder", 15));
  folderLabel = document.createElement("span");
  folderChip.append(folderLabel);
  folderChip.addEventListener("click", async () => {
    let picked: { folderId: string } | null = null;
    try {
      picked = await pickFolder(folderId || defaultFolderId);
    } catch {
      picked = null;
    }
    if (picked) {
      folderId = picked.folderId;
      folderPicked = true;
      syncTools();
      await syncFolder();
    }
    if (box.isConnected) focus(true);
  });

  // 标签芯片：打开宿主原生选择标签对话框，选择已有标签或新建标签
  tagChip = document.createElement("button");
  tagChip.type = "button";
  tagChip.className = "chip chip-tags";
  tagChip.setAttribute("aria-haspopup", "dialog");
  tagChip.setAttribute("aria-label", zh ? "选择或新建标签" : "Choose or create tags");
  tagChip.append(iconEl("tag", 15));
  tagLabel = document.createElement("span");
  tagChip.append(tagLabel);
  tagChip.addEventListener("click", async () => {
    const next = await pickTags(tags);
    if (next) {
      tags = next;
      syncTools();
    }
    if (box.isConnected) focus(true);
  });

  chips.append(dateChip, timeChip, folderChip, tagChip);

  const toolsRow = document.createElement("div");
  toolsRow.className = "composer-tools";
  const defs: { key: ToolKey; icon: string; title: string }[] = [
    { key: "reminder", icon: "timer", title: zh ? "到期提醒（进入紧急）" : "Remind at due time (goes to Urgent)" },
    { key: "flag", icon: "flag", title: zh ? "加旗标标签（进入旗标）" : "Add flag tag (goes to Flagged)" },
    { key: "repeat", icon: "refresh-cw", title: zh ? "重复任务" : "Repeat" },
  ];
  for (const d of defs) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tool";
    b.title = d.title;
    b.setAttribute("aria-label", d.title);
    b.setAttribute("aria-pressed", "false");
    b.append(iconEl(d.icon, 19));
    if (d.key === "repeat") {
      // 重复：点开宿主原生菜单选规则（每天/每周/每个工作日/每月/自定义），与详情快捷修改同一套
      b.addEventListener("click", async () => {
        const picked = await pickRepeat(b, repeat);
        if (picked === undefined) return; // 用户取消
        repeat = picked;
        // 重复需要有日期：没设日期时自动落到今天；关掉后把自动补的日期一并收回
        if (repeat && !date) {
          date = todayStr();
          dateAuto = true;
        } else if (!repeat && !reminder && !time && dateAuto) {
          date = "";
          dateAuto = false;
        }
        syncTools();
        if (box.isConnected) focus(true);
      });
      tools.set(d.key, b);
      toolsRow.append(b);
      continue;
    }
    b.addEventListener("click", () => {
      if (d.key === "reminder") reminder = !reminder;
      else if (d.key === "flag") {
        if (tags.includes(FLAG_TAG)) tags = tags.filter((t) => t !== FLAG_TAG);
        else tags = [...tags, FLAG_TAG];
      }

      if (d.key === "reminder") {
        // 提醒：没设时间时自动补「下一个整点」（日期没有也一起补）；关掉时把自动补的日期时间一并收回
        if (reminder && !time) {
          const nh = nextHourTime(date || undefined);
          time = nh.time;
          timeAuto = true;
          if (!date) {
            date = nh.date;
            dateAuto = true;
          } else if (nh.date !== date) {
            // 跨过午夜：整点落在明天，日期跟着挪一天，免得时间落在过去
            date = nh.date;
            dateAuto = true;
          }
        } else if (!reminder && timeAuto) {
          time = "";
          timeAuto = false;
          if (dateAuto && !repeat) {
            date = "";
            dateAuto = false;
          }
        }
      }
      syncTools();
      if (box.isConnected) focus(true);
    });
    tools.set(d.key, b);
    toolsRow.append(b);
  }
  syncTools();
  void initFolder();

  extra.append(chips, toolsRow);
  box.append(extra);

  const setEditing = (on: boolean) => {
    const shown = pinned || on;
    box.classList.toggle("editing", shown);
    const section = box.closest("section");
    if (section) section.classList.toggle("editing", shown);
  };

  /** 记下当前光标/选区（重绘恢复焦点时原位还原）。 */
  const saveSelection = () => {
    if (document.activeElement !== input) return;
    const len = input.value.length;
    selections.set(key, {
      start: input.selectionStart ?? len,
      end: input.selectionEnd ?? len,
    });
  };
  input.addEventListener("select", saveSelection);
  input.addEventListener("keyup", saveSelection);
  input.addEventListener("pointerup", saveSelection);
  input.addEventListener("blur", saveSelection);

  const focus = (quiet = false, keepSelection = false) => {
    activeKey = key;
    setEditing(true);
    fitInput();
    const wasFocused = document.activeElement === input;
    input.focus({ preventScroll: quiet });
    if (!wasFocused) {
      const len = input.value.length;
      // 重绘恢复：回到原来的光标位置；主动点开添加：光标放到末尾
      const saved = keepSelection ? selections.get(key) : undefined;
      const start = saved ? Math.min(Math.max(0, saved.start), len) : len;
      const end = saved ? Math.min(Math.max(0, saved.end), len) : len;
      try {
        input.setSelectionRange(start, end);
      } catch {
        /* ignore */
      }
    }
  };
  const blur = () => {
    if (activeKey === key) activeKey = null;
    input.blur();
    setEditing(false);
  };

  /* ---- AI 识别：用应用自带的模型把一句话解析成事项字段 ---- */
  let aiBusy = false;
  const runAi = async (): Promise<void> => {
    if (aiBusy) return;
    const raw = input.value.trim();
    if (!raw) {
      void nt.ui.toast(zh ? "先写下事项，AI 会帮你识别" : "Type a task first — AI will fill it in");
      focus(true);
      return;
    }
    const aiApi = nt.ai;
    if (!aiApi) {
      void nt.ui.toast(zh ? "当前环境没有可用的 AI" : "AI isn't available here");
      return;
    }
    aiBusy = true;
    aiBtn.classList.add("busy");
    aiBtn.disabled = true;
    try {
      let available: { model: string; images: boolean } | null = null;
      try {
        available = await aiApi.available();
      } catch {
        available = null;
      }
      if (!available) {
        void nt.ui.toast(
          zh
            ? "还没有可用的 AI 模型，请先在「设置 → AI 整理」里配置"
            : "No AI model yet — set one up in Settings → AI organize",
        );
        return;
      }
      const { folders, tasks } = await nt.data();
      const existingTags: string[] = [];
      for (const t of tasks) {
        for (const tg of Array.isArray(t.tags) ? t.tags : []) {
          if (!existingTags.includes(tg)) existingTags.push(tg);
        }
      }
      const now = new Date();
      const weekday = zh ? `星期${"日一二三四五六"[now.getDay()]}` : now.toLocaleDateString("en", { weekday: "long" });
      const folderNames = folders.map((f) => f.name).join("、");
      const system = [
        "你是待办应用 NextTodo 的快速添加解析器。把用户的一句话解析成一个事项，只输出 JSON 对象，不要解释。",
        `今天是 ${todayStr()}（${weekday}），日期按用户本地时间计算。`,
        folderNames ? `用户的列表：${folderNames}。` : "用户还没有列表。",
        existingTags.length ? `用户已有的标签：${existingTags.join("、")}。` : "用户还没有标签。",
        'JSON 字段：{"title": string（去掉日期、时间、重复、提醒、标签等附加词后的简洁标题）, "date": "YYYY-MM-DD" 或 null（没提日期且没提时间、提醒、重复时为 null；只提时间或提醒时用今天）, "time": "HH:MM"（24 小时制）或 null, "folder": string 或 null（必须是上面列表里的名字，没有合适的用 null）, "tags": string[]（句子里 # 开头的标签，去掉 #；也识别“标签是 xx”“打标签 xx”）, "reminder": boolean（是否要到期提醒）, "repeat": boolean（是否每天重复）}',
      ].join("\n");
      let res: { text?: string; json?: unknown };
      try {
        res = await aiApi.complete({ system, messages: [{ role: "user", content: raw }], json: true });
      } catch (err) {
        const code = (err as { code?: string } | null)?.code;
        void nt.ui.toast(
          code === "too_fast"
            ? zh
              ? "AI 调用太频繁，请稍后再试"
              : "AI is busy — try again shortly"
            : code === "forbidden"
              ? zh
                ? "这台设备没有启用 AI 整理"
                : "AI organizing is off on this device"
              : zh
                ? "AI 识别失败，请重试"
                : "AI couldn't parse that — try again",
        );
        return;
      }
      let parsed: Record<string, unknown> | null = null;
      if (res && typeof res === "object") {
        if (res.json && typeof res.json === "object" && !Array.isArray(res.json)) {
          parsed = res.json as Record<string, unknown>;
        } else if (typeof res.text === "string") {
          const m = res.text.match(/\{[\s\S]*\}/);
          if (m) {
            try {
              const v = JSON.parse(m[0]) as unknown;
              if (v && typeof v === "object" && !Array.isArray(v)) parsed = v as Record<string, unknown>;
            } catch {
              parsed = null;
            }
          }
        }
      }
      if (!parsed) {
        void nt.ui.toast(zh ? "AI 的回答无法识别，请重试" : "AI's answer couldn't be read — try again");
        return;
      }

      let changed = false;
      const nextTitle = typeof parsed.title === "string" ? parsed.title.trim() : "";
      if (nextTitle) {
        input.value = nextTitle;
        drafts.set(key, nextTitle);
        fitInput();
        changed = true;
      }
      const nextDate = typeof parsed.date === "string" ? parsed.date.trim() : "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate) && !Number.isNaN(Date.parse(nextDate))) {
        date = nextDate;
        dateAuto = false;
        changed = true;
      }
      const nextTime = typeof parsed.time === "string" ? parsed.time.trim() : "";
      if (/^([01]\d|2[0-3]):[0-5]\d$/.test(nextTime)) {
        time = nextTime;
        if (!date) {
          date = todayStr();
          dateAuto = true;
        }
        changed = true;
      }
      if (typeof parsed.folder === "string" && parsed.folder.trim()) {
        const wanted = parsed.folder.trim().toLowerCase();
        const f = folders.find((x) => x.name.trim().toLowerCase() === wanted);
        if (f) {
          folderId = f.id;
          void syncFolder();
          changed = true;
        }
      }
      if (Array.isArray(parsed.tags)) {
        const next = new Set(tags);
        for (const rawTag of parsed.tags) {
          if (typeof rawTag !== "string") continue;
          const clean = rawTag.trim().replace(/^#+/, "").replace(/\s+/g, "").slice(0, 30);
          if (clean && !/^\d+$/.test(clean)) next.add(clean);
        }
        if (next.size !== tags.length) {
          tags = [...next];
          changed = true;
        }
      }
      if (parsed.reminder === true) {
        reminder = true;
        if (!date) {
          date = todayStr();
          dateAuto = true;
        }
        changed = true;
      }
      if (parsed.repeat === true) {
        repeat = { every: 1, unit: "day", from: "due" };
        if (!date) {
          date = todayStr();
          dateAuto = true;
        }
        changed = true;
      }
      syncTools();
      if (changed) {
        focus(true);
        const len = input.value.length;
        try {
          input.setSelectionRange(len, len);
        } catch {
          /* ignore */
        }
        void nt.ui.toast(zh ? "AI 已识别，确认后回车添加" : "AI filled it in — press Enter to add");
      } else {
        void nt.ui.toast(zh ? "AI 没有识别出可用的内容" : "AI didn't find anything to fill in");
      }
    } catch {
      void nt.ui.toast(zh ? "AI 识别失败，请重试" : "AI couldn't parse that — try again");
    } finally {
      aiBusy = false;
      aiBtn.classList.remove("busy");
      if (aiBtn.isConnected) aiBtn.disabled = false;
    }
  };
  aiBtn.addEventListener("click", () => void runAi());
  sendBtn.addEventListener("click", () => void submit());

  input.addEventListener("focus", () => {
    activeKey = key;
    setEditing(true);
  });
  input.addEventListener("input", () => {
    fitInput();
    saveSelection();
    if (input.value) drafts.set(key, input.value);
    else drafts.delete(key);
  });

  let downInside = 0;
  box.addEventListener("pointerdown", () => {
    downInside = Date.now();
  });
  box.addEventListener("focusout", (e) => {
    if (pinned) return;
    const next = (e as FocusEvent).relatedTarget as Node | null;
    if (next && box.contains(next)) return;
    // 等菜单 / 原生选择器 / 抽屉那一拍：焦点短暂回到 body 时不算离开；刚点过芯片工具按钮也不收起
    setTimeout(() => {
      if (!box.isConnected) return;
      if (box.contains(document.activeElement)) return;
      if (downInside && Date.now() - downInside < 600) return;
      if (activeKey === key) activeKey = null;
      if (!input.value.trim()) setEditing(false);
    }, 140);
  });

  const submit = async () => {
    const full = oneLine(input.value).trim();
    if (!full) return;
    const chars = [...full];
    const title = chars.length > MAX_TITLE ? chars.slice(0, MAX_TITLE).join("").trimEnd() : full;
    const description = chars.length > MAX_TITLE ? full : undefined;
    activeKey = key;
    setEditing(true);
    try {
      await createTask(title, {
        date: date || undefined,
        time: date && time ? time : undefined,
        folderId: folderId || undefined,
        reminder: reminder && Boolean(date),
        tags: tags.length ? [...tags] : undefined,
        repeat: repeat && Boolean(date) ? repeat : null,
        description,
      });
    } catch {
      void nt.ui.toast(zh ? "添加失败" : "Could not add");
      return;
    }
    input.value = "";
    fitInput();
    drafts.delete(key);
    selections.delete(key);
    date = opts.date ?? "";
    dateAuto = false;
    reminder = Boolean(opts.reminder);
    repeat = null;
    time = opts.time ?? "";
    tags = [...initialTags];
    folderId = defaultFolderId;
    folderPicked = false;
    syncTools();
    void syncFolder();
    await opts.onAdded();
  };

  input.addEventListener("keydown", (e) => {
    if (e.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  });

  const composer: Composer = { node: box, input, focus, blur, setEditing };
  composers.set(key, composer);
  // 恢复草稿 / 首次挂载后按真实内容高度撑开（此时节点已在 DOM 里）
  requestAnimationFrame(fitInput);
  return composer;
}
