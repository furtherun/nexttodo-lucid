import "./style.css";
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

app.replaceChildren(comp.node);
requestAnimationFrame(() => comp.focus(true));
