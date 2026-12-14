// 构建门：金额呈现的唯一出口（2026-12-14 金额口径统一）
//
// 背景：站内曾并存 6 套金额实现（formatExactAmount / formatMoney / formatCurrency 缩写 /
// 钱包私有 money2·usd·hkd / FundsShelf 私有缩写 / 各页裸 toLocaleString），同一个数在
// 财富页显示 16,081,719.54、在基金页显示 16,081,719.00，12,000 还被缩写函数渲染成「1萬」。
// 根因不是疏忽：任何页面都可以自己拼一个 toLocaleString，就没有一致性可言。
//
// 规则（两条，都只看代码不看文案）：
//   1) formatCurrency 已删除 —— 它是语言驱动的缩写，12,000 → 「1萬」，误差 16.7%，
//      且同一数字随界面语言变形。命中即 FAIL。
//   2) 金额上下文禁止裸 toLocaleString —— 一律走 formatExactAmount(v, currency)（核对档）
//      或 formatMoney(v, currency)（展示档）。allowlist 里是「不是金额」的合法用法。
//
// 不做的：不检查精度位数、不检查符号空格（那些由人工与 playbook 承担，机器判定噪声太大）。

import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve(process.cwd(), 'src');
// 只扫对客面：pages + components + 共享 ui。
// src/admin 是简体内部工具体系（不套香港用词表，桌面宽屏，金额多用缩写），
// src/mock 里的审计备注与通知文案属下一批；两者都不在本门范围内，别把范围放宽后
// 用「已全量统一」误报现状。
const SCAN_DIRS = ['pages', 'components', 'ui'].map(d => path.resolve(SRC, d));
const EXT = new Set(['.js', '.jsx']);
const SKIP = new Set(['node_modules', 'dist', '.git']);

// 合法使用 toLocaleString 的地方，每条都要写清「为什么不是金额」。
const ALLOW = new Map([
  ['src/pages/wallet/WalletApp.jsx', '钱包域自成一套：US$ 两位 / 数量按 decimals / ≈HK$ 折合'],
  ['src/pages/FeeCalculator.jsx', '起投额输入框的整数千分位（编辑态，不是金额展示）'],
  ['src/pages/Receipt.jsx', 'fmtQty 是数字资产数量，不是金额'],
  ['src/components/CryptoBits.jsx', '加密数量按 decimals 截断，不是金额'],
  ['src/components/FundsShelf.jsx', '基金货架 1/3 列宽的缩写档（万/亿），量级后缀保留'],
]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP.has(entry.name)) walk(path.join(dir, entry.name), out);
    } else if (EXT.has(path.extname(entry.name))) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

// 去掉注释，避免把说明文字当成调用。
function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

const files = SCAN_DIRS.filter(d => fs.existsSync(d)).flatMap(d => walk(d));
const hits = [];

for (const file of files) {
  const rel = path.relative(process.cwd(), file).split(path.sep).join('/');
  const raw = fs.readFileSync(file, 'utf8');
  const code = stripComments(raw);
  const lines = code.split('\n');

  lines.forEach((line, i) => {
    if (line.includes('formatCurrency(')) {
      hits.push({ rel, line: i + 1, rule: 'formatCurrency 已删除（改用 formatExactAmount / formatMoney）' });
    }
    if (line.includes('toLocaleString(') && !ALLOW.has(rel)) {
      hits.push({ rel, line: i + 1, rule: '金额上下文禁止裸 toLocaleString（走 formatExactAmount / formatMoney）' });
    }
  });
}

if (hits.length) {
  console.error(`check:money FAIL（${hits.length} 处）`);
  for (const h of hits) console.error(`  ${h.rel}:${h.line}  ${h.rule}`);
  console.error('若确属非金额用法（数量 / 编辑态 / 缩写档），加进 scripts/check-money.mjs 的 ALLOW 并写明理由。');
  process.exit(1);
}

const allowed = [...ALLOW.keys()].length;
console.log(`check:money OK（${files.length} 个文件，allowlist ${allowed} 项）`);
