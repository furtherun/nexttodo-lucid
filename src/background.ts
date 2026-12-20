import { cacheDeletedTask, readDeleted } from "./deleted-store";

/* ============================================================
 * 后台页（plugin.json background）：NextTodo 开着时一直在后台运行
 *  - 用户在本机界面里删除事项时，把删除前的快照写进「最近删除」缓存
 *  - 启动时顺手清掉超过 30 天的旧缓存
 * ========================================================== */

nt.on("task.deleted", (task) => {
  void cacheDeletedTask(task);
});

// 启动时清一次过期缓存（不改动 30 天内的记录）
void readDeleted();
