import { mountQuickEdit } from "./quick-edit";

/* ============================================================
 * 事项详情面板（plugin.json panels at: "detail"）
 *  - 出现在官方事项详情抽屉里（描述/附件下面），由宿主给位置与留白
 *  - 芯片与事项菜单项共用 quick-edit，改完用 nt.apply 写回当前事项
 *  - 是否显示由宿主自动生成的面板开关控制，插件这边始终渲染
 * ========================================================== */

const app = document.querySelector<HTMLElement>("#app")!;

/** 内容高度变化时告诉宿主撑多高（真实宿主由接口脚本做，这里也兼容预览）。 */
function reportHeight(height: number): void {
  try {
    window.parent?.postMessage({ __ntPanelSize: height }, "*");
  } catch {
    /* ignore */
  }
}

mountQuickEdit(app, { onHeight: reportHeight });
