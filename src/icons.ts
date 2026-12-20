import { iconEl } from "./core";

/* ============================================================
 * 图标：官方 nt-icon 白名单里的直接用（与宿主一致）；
 * 白名单里没有的（图钉、隐藏、红色减号、拖动柄）自绘同款 Lucide 路径。
 * ========================================================== */

const CUSTOM: Record<string, string[]> = {
  // 置顶到宫格 / 取消置顶
  pin: [
    "M12 17v5",
    "M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z",
  ],
  // 隐藏 / 不显示
  "eye-off": [
    "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49",
    "M14.084 14.158a3 3 0 0 1-4.242-4.242",
    "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
    "m2 2 20 20",
  ],
  // 编辑列表里删除列表用的红色减号（圆环里一条横线）
  "circle-minus": ["M8 12h8"],
  // 拖动排序手柄
  "grip-vertical": [
    "M9 5h.01",
    "M9 12h.01",
    "M9 19h.01",
    "M15 5h.01",
    "M15 12h.01",
    "M15 19h.01",
  ],
};

export function renderIcon(name: string, size = 18): Element {
  const paths = CUSTOM[name];
  if (!paths) return iconEl(name, size);
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  // 圆点手柄需要小圆而不是零长度线段
  if (name === "grip-vertical") {
    for (const y of [5, 12, 19]) {
      for (const x of [9, 15]) {
        const c = document.createElementNS(ns, "circle");
        c.setAttribute("cx", String(x));
        c.setAttribute("cy", String(y));
        c.setAttribute("r", "1");
        c.setAttribute("fill", "currentColor");
        c.setAttribute("stroke", "none");
        svg.append(c);
      }
    }
    return svg;
  }
  if (name === "circle-minus") {
    const c = document.createElementNS(ns, "circle");
    c.setAttribute("cx", "12");
    c.setAttribute("cy", "12");
    c.setAttribute("r", "10");
    svg.append(c);
  }
  for (const d of paths) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}
