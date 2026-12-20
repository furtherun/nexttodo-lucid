import { generateNKeysBetween } from "fractional-indexing";

/* ============================================================
 * 列表长按 / 鼠标拖动排序：事项列表与首页文件夹列表共用。
 * 手势：触屏长按 420ms 进入拖动，鼠标按住移动直接拖；松手后
 * 用 fractional-indexing 在前后邻居之间取一个排序键写回应用。
 * ========================================================== */

export type DragSort = {
  /** 要拖动的行元素；`row.dataset.id` / `row.dataset.sortKey` 记录它的 ID 与当前排序键。 */
  row: HTMLElement;
  /** 同一列表里的行选择器（`:scope > <sel>`），用来取前后邻居与整组重排。 */
  rowSel: string;
  /** 拖动中给行加的浮起样式类。 */
  dragClass: string;
  /** 是否允许拖动（如事项行只有可排序列表才可拖）；不传则始终可拖。 */
  sortable?: () => boolean;
  /** 触发拖动的元素（事项行是 .row-front，文件夹是整行）。 */
  handle?: HTMLElement;
  /** 点按手柄上要忽略的区域（事项行的勾选圈）。 */
  ignoreSel?: string;
  /** 拖动到目标顺序后落盘：`{ id, sortKey }[]` 是要写的改动，返回 Promise。 */
  apply: (changes: { id: string; sortKey: string }[]) => Promise<void>;
  /** 拖完（或整组重排）后重绘页面。 */
  onChanged: () => void | Promise<void>;
  /** 长按不移动时改为触发它（如首页列表长按置顶）；鼠标移过阈值仍可拖动，触屏拖动只在没设它时可用。 */
  holdAction?: () => void;
  /** 长按触发时间，默认 420ms。 */
  holdDelay?: number;
};

export function makeDragSort(cfg: DragSort): void {
  const { row, rowSel, dragClass, apply, onChanged } = cfg;
  const handle = cfg.handle ?? row;
  const sortable = cfg.sortable ?? (() => true);
  const ignoreSel = cfg.ignoreSel;
  const holdAction = cfg.holdAction;
  const holdDelay = cfg.holdDelay ?? 420;

  let suppressUntil = 0;
  const suppressClick = () => {
    suppressUntil = performance.now() + 320;
  };

  type Gesture = {
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    mode: "pending" | "drag" | "dead";
    timer: number;
    grabOffset: number;
    initialOrder: string[];
    moved: boolean;
    holdFired: boolean;
  };
  let g: Gesture | null = null;
  let touchBlocker: ((e: TouchEvent) => void) | null = null;

  const order = (list: HTMLElement) =>
    [...list.querySelectorAll<HTMLElement>(`:scope > ${rowSel}`)].map((el) => el.dataset.id ?? "");

  const begin = (ev: PointerEvent) => {
    if (!g) return;
    g.mode = "drag";
    g.initialOrder = row.parentElement ? order(row.parentElement) : [];
    g.grabOffset = ev.clientY - row.getBoundingClientRect().top;
    row.classList.add(dragClass);
    suppressClick();
    try {
      handle.setPointerCapture(g.pointerId);
    } catch {
      /* ignore */
    }
    touchBlocker = (e: TouchEvent) => {
      if (g?.mode === "drag") e.preventDefault();
    };
    row.addEventListener("touchmove", touchBlocker, { passive: false });
    try {
      void nt.device?.vibrate?.(8)?.catch?.(() => {});
    } catch {
      /* ignore */
    }
  };

  const move = (y: number) => {
    const list = row.parentElement;
    if (!g || g.mode !== "drag" || !list) return;
    row.style.transition = "none";
    row.style.transform = "";
    const siblings = [...list.children].filter(
      (el): el is HTMLElement => el !== row && el.matches(rowSel),
    );
    let before: HTMLElement | null = null;
    for (const sib of siblings) {
      const r = sib.getBoundingClientRect();
      if (y < r.top + r.height / 2) {
        before = sib;
        break;
      }
    }
    if (before === null) {
      if (list.lastElementChild !== row) {
        // 保持列表末尾的非可拖行（如首页「最近删除」）仍在最后
        let anchor: Element | null = null;
        for (let i = list.children.length - 1; i >= 0; i--) {
          const el = list.children[i]!;
          if (el === row) continue;
          if (el.matches(rowSel)) break;
          anchor = el;
        }
        if (anchor) list.insertBefore(row, anchor);
        else list.append(row);
      }
    } else if (row.nextElementSibling !== before) {
      list.insertBefore(row, before);
    }
    const dy = y - row.getBoundingClientRect().top - g.grabOffset;
    row.style.transform = `translateY(${dy}px)`;
    const edge = 90;
    if (y < edge) window.scrollBy(0, -7);
    else if (y > window.innerHeight - edge - 70) window.scrollBy(0, 7);
  };

  const finish = async (cur: Gesture) => {
    if (touchBlocker) {
      row.removeEventListener("touchmove", touchBlocker);
      touchBlocker = null;
    }
    row.classList.remove(dragClass);
    row.style.transform = "";
    row.style.transition = "";
    const list = row.parentElement;
    const now = list ? order(list) : [];
    if (!list || now.join("|") === cur.initialOrder.join("|")) return;

    const prevEl = row.previousElementSibling;
    const nextEl = row.nextElementSibling;
    const prevKey = prevEl?.matches(rowSel) ? (prevEl as HTMLElement).dataset.sortKey || null : null;
    const nextKey = nextEl?.matches(rowSel) ? (nextEl as HTMLElement).dataset.sortKey || null : null;
    try {
      const key = generateNKeysBetween(prevKey, nextKey, 1)[0]!;
      row.dataset.sortKey = key;
      await apply([{ id: row.dataset.id ?? "", sortKey: key }]);
    } catch {
      // 键异常时整组重排
      const rows = [...list.querySelectorAll<HTMLElement>(`:scope > ${rowSel}`)];
      const keys = generateNKeysBetween(null, null, rows.length);
      const changes = rows.map((el, i) => {
        el.dataset.sortKey = keys[i]!;
        return { id: el.dataset.id ?? "", sortKey: keys[i]! };
      });
      try {
        await apply(changes);
      } catch {
        /* ignore */
      }
    }
    await onChanged();
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (ignoreSel && (e.target as HTMLElement).closest(ignoreSel)) return;
    if (g) return;
    g = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      mode: "pending",
      timer: 0,
      grabOffset: 0,
      initialOrder: [],
      moved: false,
      holdFired: false,
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    if (holdAction) {
      // 长按不移动：交给 holdAction（如置顶到宫格），不再进入拖动
      const cur = g;
      g.timer = window.setTimeout(() => {
        if (g !== cur || g.mode !== "pending" || g.moved) return;
        cur.mode = "dead";
        cur.holdFired = true;
        suppressClick();
        try {
          void nt.device?.vibrate?.(8)?.catch?.(() => {});
        } catch {
          /* ignore */
        }
        holdAction();
      }, holdDelay);
    } else if (e.pointerType !== "mouse" && sortable()) {
      const cur = g;
      g.timer = window.setTimeout(() => {
        if (g === cur && g.mode === "pending" && !g.moved) begin(e);
      }, 420);
    }
  };

  const onMove = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.pointerId || g.mode === "dead") return;
    if (g.mode === "pending") {
      const dx = e.clientX - g.startX;
      const dy = e.clientY - g.startY;
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      g.moved = true;
      window.clearTimeout(g.timer);
      if (g.pointerType === "mouse" && sortable()) {
        begin(e);
        return;
      }
      g.mode = "dead";
      return;
    }
    if (e.cancelable) e.preventDefault();
    move(e.clientY);
  };

  const detach = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onCancel);
  };

  const onUp = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.pointerId) return;
    const cur = g;
    g = null;
    detach();
    window.clearTimeout(cur.timer);
    if (cur.mode === "drag") void finish(cur);
    else if (cur.holdFired) suppressClick();
  };

  const onCancel = (e: PointerEvent) => {
    if (!g || e.pointerId !== g.pointerId) return;
    const cur = g;
    g = null;
    detach();
    window.clearTimeout(cur.timer);
    if (cur.mode === "drag") {
      row.classList.remove(dragClass);
      row.style.transform = "";
      row.style.transition = "";
      if (touchBlocker) {
        row.removeEventListener("touchmove", touchBlocker);
        touchBlocker = null;
      }
      void onChanged();
    }
  };

  handle.addEventListener("pointerdown", onDown);
  // 拖完那一小段别把松手当成点击
  handle.addEventListener(
    "click",
    (e) => {
      if (performance.now() < suppressUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true,
  );
}
