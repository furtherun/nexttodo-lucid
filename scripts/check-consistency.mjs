#!/usr/bin/env node
/* ============================================================
 * 三处入口一致性自检
 *
 * 插件里同一批功能有三个入口，用户可能在任何一处用到：
 *   ① 今天 / 计划页里直接点开行内编辑区      → src/composer.ts
 *   ② 右下角加号打开的快捷添加对话框        → src/dialog-quick.ts → src/composer.ts
 *   ③ 事项详情里的插件快捷修改面板          → src/quick-edit.ts
 *
 * ①② 共用 composer.ts，所以 ① 和 ② 天然一致；③ 是独立实现，
 * 最容易和前两处跑偏。这里把「必须共用同一套实现」写成检查，
 * 以后新增或改动功能时跑一遍，避免只改了一处。
 *
 * 用法：node scripts/check-consistency.mjs
 * ============================================================ */

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(root, rel), "utf8");

/* ---- 三处入口的文件 ---- */
const ENTRIES = [
  { key: "①行内编辑区", file: "src/composer.ts" },
  { key: "②快捷添加对话框", file: "src/dialog-quick.ts" },
  { key: "③详情快捷修改面板", file: "src/quick-edit.ts" },
];

/* ---- 必须共用同一套实现的功能 ----
 * shared：实现放在这个共享模块里，各入口都从它取；
 * check：入口文件里必须出现这个名字（说明确实走了共享实现）。 */
const SHARED_RULES = [
  {
    feature: "重复规则菜单（每天/每周/每个工作日/每月/自定义）",
    shared: "src/repeat.ts",
    check: "pickRepeat",
    entries: ["src/composer.ts", "src/quick-edit.ts"],
    note: "①②③ 都用 pickRepeat 打开同一个菜单",
  },
  {
    feature: "重复规则的文案",
    shared: "src/repeat.ts",
    check: "repeatLabel",
    entries: ["src/composer.ts", "src/quick-edit.ts"],
    note: "按钮提示写当前规则，各处措辞一致",
  },
  {
    feature: "提醒没设时间时补下一个整点",
    shared: "src/core.ts",
    check: "nextHourTime",
    entries: ["src/composer.ts", "src/quick-edit.ts"],
    note: "两处都用 nextHourTime 算整点",
  },
];

/* ---- 只能出现在一处、别处不许自己写一份的功能 ---- */
const UNIQUE_RULES = [
  {
    feature: "下一个整点的计算",
    shared: "src/core.ts",
    symbol: "nextHour",
    forbidden: ["src/composer.ts", "src/quick-edit.ts"],
    note: "nextHour 只在 core 里实现",
  },
];

/* ---- 检查 ---- */
let failed = 0;
const fail = (msg) => {
  failed++;
  console.error(`  ✗ ${msg}`);
};
const ok = (msg) => console.log(`  ✓ ${msg}`);

console.log("三处入口一致性检查\n");

for (const rule of SHARED_RULES) {
  console.log(`${rule.feature}`);
  if (!existsSync(join(root, rule.shared))) {
    fail(`共享实现不存在：${rule.shared}`);
  } else {
    ok(`共享实现：${rule.shared}`);
  }
  for (const file of rule.entries) {
    const src = read(file);
    if (src.includes(rule.check)) ok(`${file} 用了 ${rule.check}`);
    else fail(`${file} 没有引用 ${rule.check}（这一处可能漏改）`);
  }
  console.log(`  · ${rule.note}\n`);
}

for (const rule of UNIQUE_RULES) {
  console.log(`${rule.feature}（不该有第二份实现）`);
  for (const file of rule.forbidden) {
    const src = read(file);
    // 只查「自己实现函数定义」的情况：function xxx( 或 const xxx = (…) =>
    const defines = new RegExp(`(function|const|let)\\s+${rule.symbol}\\b`);
    if (defines.test(src)) fail(`${file} 自己实现了一份 ${rule.symbol}`);
    else ok(`${file} 没有自己的 ${rule.symbol}`);
  }
  console.log(`  · ${rule.note}\n`);
}

/* ---- 入口文件本身要在 ---- */
console.log("入口文件");
for (const e of ENTRIES) {
  if (existsSync(join(root, e.file))) ok(`${e.key} → ${e.file}`);
  else fail(`${e.key} 的文件不存在：${e.file}`);
}

console.log();
if (failed) {
  console.error(`不一致：${failed} 处需要处理`);
  process.exit(1);
}
console.log("三处入口一致。");
