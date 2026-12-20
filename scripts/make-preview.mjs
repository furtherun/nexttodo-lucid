// 生成独立预览页：把构建出的单文件插件页面/对话框复制到 preview/，注入模拟宿主（mock.js / mock.css）。
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const v = Date.now();
const inject = `
    <link rel="stylesheet" href="./mock.css?v=${v}" />
    <script src="./icons.js?v=${v}"></script>
    <script src="./mock.js?v=${v}"></script>
`;

/** @param {string} srcFile dist/plugin 下的文件 @param {string} destName preview 下的文件名 */
function emitFrame(srcFile, destName) {
  const src = join(root, "dist", "plugin", srcFile);
  if (!existsSync(src)) {
    console.warn("missing build output:", src);
    return;
  }
  const html = readFileSync(src, "utf8");
  const out = html.replace("</head>", `${inject}  </head>`);
  const dest = join(root, "preview", destName);
  writeFileSync(dest, out);
  console.log("preview written:", dest);
}

emitFrame("index.html", "frame-index.html");
emitFrame("settings.html", "frame-settings.html");

// 后台页（plugin.json 的 background）：preview/frame-background.html（模拟宿主不会自动加载，测试页按需挂）
const manifest = JSON.parse(readFileSync(join(root, "plugin.json"), "utf8"));
if (manifest.background) emitFrame(manifest.background, "frame-background.html");
for (const d of manifest.dialogs ?? []) emitFrame(d.file, `frame-dialog-${d.id}.html`);
for (const p of manifest.panels ?? []) emitFrame(p.file, `frame-panel-${p.id}.html`);
