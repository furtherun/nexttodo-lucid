import "./settings.css";

type Slot = "morning" | "afternoon" | "evening";
type MonthDayMode = "start" | "end" | "fixed";
type MonthDay = { mode: MonthDayMode; day: number };

const SLOTS: Slot[] = ["morning", "afternoon", "evening"];
const SLOTS_KEY = "slots";
const MONTHDAY_KEY = "monthDay";
const SHOW_EXISTING_KEY = "showExisting";
const DEFAULT_SLOTS: Record<Slot, string> = { morning: "09:00", afternoon: "14:00", evening: "20:00" };
const DEFAULT_MONTHDAY: MonthDay = { mode: "start", day: 1 };

const zh = nt.context.language === "zh";
const label: Record<Slot, string> = zh
  ? { morning: "上午", afternoon: "下午", evening: "今晚" }
  : { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => document.querySelector<T>(sel)!;

/* ---- 分组标题与说明（标题走 nt-card 的 label，说明走 note 槽，沿用应用设置页排版） ---- */
$("#card-show").setAttribute("label", zh ? "显示" : "Display");
$("#card-slots").setAttribute("label", zh ? "默认事项时间" : "Default due times");
$("#card-monthday").setAttribute("label", zh ? "计划 · 月份默认日期" : "Planned · default day of month");

$("#show-desc").textContent = zh
  ? "关闭后，「今天」的各时段和「计划」的各日期不再列出已有事项，只保留灰显的标题；点标题即可直接录入。"
  : "When off, Today's slots and Planned dates no longer list existing tasks: only muted headings stay, and tapping one starts typing.";
$("#label-show-existing").textContent = zh ? "显示已有事项" : "Show existing tasks";

$("#desc").textContent = zh
  ? "在“今天”页添加事项时，各时段自动填入的截止时间。"
  : "Default due times filled in when adding tasks on the Today page.";
$("#monthday-desc").textContent = zh
  ? "给“计划”里的未来月份添加事项时，默认选该月的哪一天；本月其他时间会自动接着今天往后排。"
  : "Default day when adding to a future month group on the Planned page; “Rest of this month” automatically continues from today.";
$("#label-monthday").textContent = zh ? "默认日期" : "Default day";
$("#label-fixed-day").textContent = zh ? "指定日期（1–31）" : "Specific day (1–31)";

async function readSlots(): Promise<Record<Slot, string>> {
  const saved = await nt.storage.get(SLOTS_KEY);
  const out = { ...DEFAULT_SLOTS };
  if (saved && typeof saved === "object") {
    const obj = saved as Record<string, unknown>;
    for (const slot of SLOTS) {
      const v = obj[slot];
      if (typeof v === "string" && /^\d{2}:\d{2}$/.test(v)) out[slot] = v;
    }
  }
  return out;
}
async function readMonthDay(): Promise<MonthDay> {
  const saved = await nt.storage.get(MONTHDAY_KEY);
  if (saved && typeof saved === "object") {
    const obj = saved as Record<string, unknown>;
    const mode = obj.mode;
    const day = Number(obj.day);
    if (mode === "start" || mode === "end" || mode === "fixed") {
      return { mode, day: Number.isFinite(day) && day >= 1 && day <= 31 ? day : 1 };
    }
  }
  return { ...DEFAULT_MONTHDAY };
}
async function readShowExisting(): Promise<boolean> {
  const saved = await nt.storage.get(SHOW_EXISTING_KEY);
  return typeof saved === "boolean" ? saved : true;
}

const saved = (): Promise<void> => nt.ui.toast(zh ? "已保存" : "Saved");

/* ---- 显示已有事项 ---- */
const showSwitch = $<HTMLElement & { checked: boolean }>("#switch-show-existing");
showSwitch.checked = await readShowExisting();
showSwitch.addEventListener("change", () => {
  void nt.storage.set(SHOW_EXISTING_KEY, showSwitch.checked).then(saved);
});

/* ---- 三段时间 ---- */
const slots = await readSlots();
for (const slot of SLOTS) {
  $(`#label-${slot}`).textContent = label[slot];
  const time = $<HTMLElement & { value: string }>(`#time-${slot}`);
  time.setAttribute("value", slots[slot]);
  time.addEventListener("change", () => {
    const value = time.getAttribute("value");
    if (!value || !/^\d{2}:\d{2}$/.test(value)) return;
    slots[slot] = value;
    void nt.storage.set(SLOTS_KEY, slots).then(saved);
  });
}

/* ---- 计划默认日期 ---- */
const monthDay = await readMonthDay();
const select = $<HTMLElement & { value: string }>("#select-monthday");
const OPTS: { value: MonthDayMode; zh: string; en: string }[] = [
  { value: "start", zh: "月初（1 号）", en: "Start of month (1st)" },
  { value: "end", zh: "月末（最后一天）", en: "End of month (last day)" },
  { value: "fixed", zh: "指定某一天", en: "Specific day" },
];
for (const o of OPTS) {
  const option = document.createElement("option");
  option.setAttribute("value", o.value);
  option.setAttribute("label", zh ? o.zh : o.en);
  select.append(option);
}
select.value = monthDay.mode;

const fixedRow = $("#row-fixed-day");
const fixedInput = $<HTMLInputElement>("#input-fixed-day");
fixedInput.value = String(monthDay.day);
const showFixed = () => {
  fixedRow.hidden = select.value !== "fixed";
};
showFixed();

select.addEventListener("change", () => {
  monthDay.mode = select.value as MonthDayMode;
  showFixed();
  void nt.storage.set(MONTHDAY_KEY, monthDay).then(saved);
});
fixedInput.addEventListener("change", () => {
  const n = Math.min(31, Math.max(1, Math.round(Number(fixedInput.value) || 1)));
  fixedInput.value = String(n);
  monthDay.day = n;
  void nt.storage.set(MONTHDAY_KEY, monthDay).then(saved);
});
