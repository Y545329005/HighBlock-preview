// 构建门：扫描 src 下「被引用但没有绑定」的标识符（no-undef）
//
// 背景（2026-12-13）：区间替换重写页面时把夹在中间的模块级常量一起删掉，
// 例如 candlesOf。JS 里引用未定义标识符语法合法，vite build / 语法检查都不报，
// 只有用户点进 #wallet/market-detail/:code 才抛 ReferenceError。
// 这里用 Babel 的作用域分析把这一批错误提前到构建期。
//
// 约束：
// - 不新增依赖：解析器来自 @vitejs/plugin-react 已带入的 @babel/parser；
//   万一下游升级后找不到，只警告并跳过（exit 0），绝不把构建锁死。
// - 只报「自由变量」，不做风格检查；JSX 组件名不算引用（缺 import 时由 vite 拦）。
// - 需要放行新的浏览器/宿主全局时，把它加进 GLOBALS（保持按字母分组）。

import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.cwd(), 'src');
const EXT = new Set(['.js', '.jsx']);
const SKIP = new Set(['node_modules', 'dist', '.git']);

const GLOBALS = new Set([
  // 宿主
  'window', 'document', 'navigator', 'console', 'localStorage', 'sessionStorage',
  'history', 'location', 'performance', 'crypto', 'globalThis',
  // 定时与帧
  'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'requestAnimationFrame', 'cancelAnimationFrame', 'queueMicrotask',
  // 内建
  'Date', 'Math', 'Number', 'String', 'Boolean', 'Array', 'Object', 'JSON',
  'Map', 'Set', 'WeakMap', 'WeakSet', 'Promise', 'Error', 'TypeError', 'RangeError',
  'RegExp', 'Symbol', 'BigInt', 'Intl', 'URL', 'URLSearchParams', 'FormData',
  'ArrayBuffer', 'DataView', 'Uint8Array', 'Uint32Array', 'indexedDB',
  'isNaN', 'parseInt', 'parseFloat', 'encodeURIComponent', 'decodeURIComponent',
  'atob', 'btoa', 'structuredClone', 'undefined', 'NaN', 'Infinity',
  // DOM / 浏览器 API
  'fetch', 'Blob', 'File', 'FileReader', 'Image', 'Audio', 'Worker',
  'AbortController', 'TextEncoder', 'TextDecoder', 'Event', 'CustomEvent',
  'PointerEvent', 'KeyboardEvent', 'MouseEvent', 'HTMLElement', 'Element', 'Node',
  'ResizeObserver', 'IntersectionObserver', 'MutationObserver',
  'CSS', 'alert', 'confirm', 'prompt', 'devicePixelRatio',
]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) walk(path.join(dir, entry.name), out);
      continue;
    }
    if (EXT.has(path.extname(entry.name))) out.push(path.join(dir, entry.name));
  }
  return out;
}

let parse;
let traverse;
try {
  ({ parse } = await import('@babel/parser'));
  const mod = await import('@babel/traverse');
  // CJS 走 ESM import 时，函数可能挂在 mod.default.default 上
  const cand = mod.default ?? mod;
  traverse = typeof cand === 'function' ? cand : cand.default;
} catch {
  console.warn('check:freevars 跳过：未找到 @babel/parser（依赖来自 @vitejs/plugin-react），不影响本次构建。');
  process.exit(0);
}

const files = fs.existsSync(SRC) ? walk(SRC) : [];
const findings = [];

for (const file of files) {
  const code = fs.readFileSync(file, 'utf8');
  let ast;
  try {
    ast = parse(code, { sourceType: 'module', plugins: ['jsx'] });
  } catch (err) {
    findings.push({ file, line: 0, name: `解析失败: ${err.message}` });
    continue;
  }
  const seen = new Set();
  traverse(ast, {
    Program(programPath) {
      programPath.traverse({
        ReferencedIdentifier(p) {
          const { name } = p.node;
          if (GLOBALS.has(name)) return;
          // 只用 getBinding 判断：hasGlobal 会把「未解析的引用」本身记成全局，恒为真
          if (p.scope.getBinding(name)) return;
          const line = p.node.loc ? p.node.loc.start.line : 0;
          const key = `${name}:${line}`;
          if (seen.has(key)) return;
          seen.add(key);
          findings.push({ file, line, name });
        },
      });
    },
  });
}

if (!findings.length) {
  console.log(`check:freevars OK（${files.length} 个文件，无未定义标识符）`);
  process.exit(0);
}

console.error(`check:freevars FAIL（${findings.length} 处未定义标识符）`);
for (const f of findings) {
  const rel = path.relative(process.cwd(), f.file);
  console.error(`  ${rel}:${f.line}  ${f.name}`);
}
console.error('若是新增的浏览器/宿主全局，请加进 scripts/check-freevars.mjs 的 GLOBALS。');
process.exit(1);
