import "./dialog-base.css";
import "./dialog-quick.css";
import { makeComposer } from "./composer";

/* ============================================================
 * 「快捷添加」对话框（plugin.json dialogs: quick-add）
 *  - 由宿主 nt.ui.dialog 盖在整个窗口上（手机上是底部面板），标题栏与遮罩都是宿主的
 *  - 这里只放编辑区：标题 + AI 识别、日期/时间/列表/标签芯片、提醒/旗标/重复工具
 *  - 打开时的默认值（日期、时间、列表、标签、提醒、旗标）由 args 传进来
 *  - 添加成功后 close({ added: true })，关闭后由打开它的页面刷新
 * ========================================================== */

document.documentElement.classList.add("dlg-page");

type QuickArgs = {
  date?: string;
  time?: string;
  folderId?: string;
  tags?: string[];
  flag?: boolean;
  reminder?: boolean;
};

function readArgs(): QuickArgs {
  const raw = nt.context?.args;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const o = raw as Record<string, unknown>;
  const out: QuickArgs = {};
  if (typeof o.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.date)) out.date = o.date;
  if (typeof o.time === "string" && /^\d{2}:\d{2}$/.test(o.time)) out.time = o.time;
  if (typeof o.folderId === "string" && o.folderId) out.folderId = o.folderId;
  if (Array.isArray(o.tags)) {
    const tags = o.tags.filter((t): t is string => typeof t === "string" && t.trim() !== "");
    if (tags.length) out.tags = tags;
  }
  if (o.flag === true) out.flag = true;
  if (o.reminder === true) out.reminder = true;
  return out;
}

const app = document.querySelector<HTMLElement>("#app")!;
app.className = "dlg dlg-quick";

const comp = makeComposer({
  ...readArgs(),
  key: "dialog-quick",
  editing: true,
  alwaysOpen: true,
  onAdded: async () => {
    try {
      await nt.ui.close({ added: true });
    } catch {
      /* 对话框已被关掉 */
    }
  },
});

// 让浏览器在 iframe 第一次可聚焦时就把焦点交给输入框
comp.input.setAttribute("autofocus", "");
app.replaceChildren(comp.node);

/* 宿主打开对话框后会把焦点放到面板/关闭键上（Radix Dialog 的 onOpenAutoFocus），
 * 弹入动画与挂载也可能晚于第一帧。这里在约 5 秒内持续把焦点拉进 iframe 并放到输入框上；
 * 用户一旦自己在别处按下或按键就立即停手，不再抢焦点。
 *
 * 关键点：iframe 自身没有键盘焦点时，里面的 document.activeElement 也可能已经是输入框，
 * 光看 activeElement 会误以为已经聚焦（光标其实不出现），所以必须同时检查 document.hasFocus()，
 * 并先调用 window.focus() 把焦点拉进 iframe 再聚焦输入框。 */
let wantFocus = true;
let tries = 0;
const stopFocusing = () => {
  wantFocus = false;
};
document.addEventListener("pointerdown", stopFocusing, { capture: true, once: true });
document.addEventListener(
  "keydown",
  (e) => {
    if (e.target !== comp.input) stopFocusing();
  },
  { capture: true, once: true },
);
const inputFocused = () => document.hasFocus() && document.activeElement === comp.input;
const grabFocus = () => {
  if (!wantFocus || !comp.node.isConnected) return;
  if (inputFocused()) return;
  try {
    window.focus();
  } catch {
    /* ignore */
  }
  comp.focus(true);
  if (!inputFocused()) {
    try {
      comp.input.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
  }
};
const refocus = () => {
  grabFocus();
};
const tryFocus = () => {
  if (!wantFocus) return;
  grabFocus();
  tries += 1;
  if (tries < 50 && wantFocus) setTimeout(tryFocus, tries < 12 ? 50 : 100);
};
// 焦点被宿主（或别的窗口事件）再次拿走时，只要用户还没操作过就继续拉回来
window.addEventListener("blur", () => {
  if (wantFocus && comp.node.isConnected) setTimeout(tryFocus, 30);
});
window.addEventListener("focus", refocus);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refocus();
});
requestAnimationFrame(() => requestAnimationFrame(tryFocus));
setTimeout(tryFocus, 120);
