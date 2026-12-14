// 内容块模型（2026-12-14 试点）：dossier.business 段的 AI 维护契约。
// 背景与决策见 docs/dev/项目详情内容块API规范-试点.md：
//   骨架字段（deal / sector / offering / 路演事实）保持结构化不变；
//   叙述段落允许「块级富文本」——带类型的块数组，AI 按 JSON Schema 输出，
//   渲染端按块类型映射现有版式，结构与内容分离。
// 本文件是纯数据 + 纯函数，无 React 依赖；API 接入时校验逻辑可直接复用。

export const BLOCK_TYPES = ['para', 'kv', 'bullets', 'note'];

// 单块 zh 文本长度上限：超过 600 字在 390px 手机上超过三屏，
// 超限说明 AI 没按段落切块——API 侧退回重写，不静默截断。
export const MAX_BLOCK_CHARS = 600;

// bullets 块的最少条目数：只有一条要点应写成 para，单条 bullets 是伪结构。
export const MIN_BULLET_ITEMS = 2;

// 纯文本红线：块内文本不允许出现 HTML / Markdown 标记字符。
// 渲染端一律 textContent（双保险），这里在数据入口再拦一次。
const MARKUP_RE = /[<>`]|&[a-zA-Z#0-9]+;|\*\*|(^|\n)\s*#{1,6}\s/;

// 双语对：{ zh: 非空字符串, en?: 字符串 }。en 缺省时渲染回落 zh（contentText 语义）。
function isLangPair(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v)
    && typeof v.zh === 'string' && v.zh.trim().length > 0
    && (v.en === undefined || v.en === null || typeof v.en === 'string');
}

function checkText(v, where, errors) {
  if (typeof v !== 'string') {
    errors.push(`${where}: 文本必须是字符串（纯文本，不允许 HTML/Markdown）`);
    return;
  }
  if (MARKUP_RE.test(v)) {
    errors.push(`${where}: 含 HTML/Markdown 标记字符，块内容只允许纯文本`);
  }
}

function checkPair(v, where, errors, required = true) {
  if (v === null || v === undefined) {
    if (required) errors.push(`${where}: zh 必填`);
    return;
  }
  if (!isLangPair(v)) {
    errors.push(`${where}: 必须是 { zh, en? } 双语对，zh 为非空字符串`);
    return;
  }
  checkText(v.zh, `${where}.zh`, errors);
  if (v.en) checkText(v.en, `${where}.en`, errors);
  if (typeof v.zh === 'string' && v.zh.length > MAX_BLOCK_CHARS) {
    errors.push(`${where}.zh: 超过单块 ${MAX_BLOCK_CHARS} 字上限，请拆分为多个 para 块`);
  }
}

// 旧形态判定：{label, value, note}[] 条目数组（import-projects.mjs 产出的现行形态）。
// 混合形态（部分带 type 部分带 label）不属于任何一种，校验报错、归一化按首项判定。
export function isLegacyRows(value) {
  return Array.isArray(value) && value.length > 0
    && value.every((r) => r && typeof r === 'object' && !('type' in r) && ('label' in r || 'value' in r));
}
// 块数组判定（2026-12-14 第二批）：叙述段渲染分支用——真块数组走 ContentBlocks，
// 旧 label-value 数组走原渲染路径。与 isLegacyRows 对偶：元素带 type 字符串即块。
// 与 isLegacyRows 互斥（前者要求无 type、这里要求有），混合形态两者都为 false，由调用方兜底。
export function isBlockArray(value) {
  return Array.isArray(value) && value.length > 0
    && value.every((b) => !!b && typeof b === 'object' && typeof b.type === 'string');
}

// API 入口校验。旧形态不是本 schema 的对象，直接放行（渲染端会归一化）；
// 返回 { ok, errors[], legacy? }。
export function validateBlocks(value) {
  const errors = [];
  if (!Array.isArray(value) || value.length === 0) {
    return { ok: false, errors: ['business 必须是非空的块数组'] };
  }
  if (isLegacyRows(value)) return { ok: true, errors: [], legacy: true };

  let prevType = null;
  value.forEach((b, i) => {
    const where = `blocks[${i}]`;
    if (!b || typeof b !== 'object' || Array.isArray(b)) {
      errors.push(`${where}: 必须是块对象`);
      return;
    }
    if (BLOCK_TYPES.indexOf(b.type) === -1) {
      errors.push(`${where}.type: 未知块类型「${b.type}」，允许 ${BLOCK_TYPES.join(' / ')}`);
      return;
    }
    // 相邻两个 para 合并检查：AI 应把连贯叙述并成一块，或改用 bullets 分条。
    if (b.type === 'para' && prevType === 'para') {
      errors.push(`${where}: 相邻两个 para 块应合并为一块`);
    }
    prevType = b.type;

    if (b.type === 'para' || b.type === 'note') {
      checkPair(b, where, errors);
    } else if (b.type === 'kv') {
      checkPair(b.label, `${where}.label`, errors, false);
      checkPair(b.value, `${where}.value`, errors);
      if (b.note !== undefined && b.note !== null) checkPair(b.note, `${where}.note`, errors, false);
    } else if (b.type === 'bullets') {
      if (!Array.isArray(b.items) || b.items.length < MIN_BULLET_ITEMS) {
        errors.push(`${where}.items: 至少 ${MIN_BULLET_ITEMS} 条，单条要点请改用 para`);
      } else {
        b.items.forEach((it, j) => checkPair(it, `${where}.items[${j}]`, errors));
      }
    }
  });
  return { ok: errors.length === 0, errors };
}

// 渲染端归一化：把任意形态（旧条目 / 块数组）收敛成块数组，组件只认块。
// 对存量数据从宽（未知块丢弃并 console.warn，不静默也不崩）；API 侧的严格校验走 validateBlocks。
export function normalizeToBlocks(value) {
  if (!Array.isArray(value)) return [];
  if (isLegacyRows(value)) {
    return value.map((r) => ({
      type: 'kv',
      label: r.label || null,
      value: r.value || null,
      note: r.note || null,
    }));
  }
  const out = [];
  value.forEach((b, i) => {
    if (!b || typeof b !== 'object' || BLOCK_TYPES.indexOf(b.type) === -1) {
      console.warn(`[contentBlocks] blocks[${i}] 类型「${b && b.type}」不在 ${BLOCK_TYPES.join('/')}，已丢弃`);
      return;
    }
    out.push(b);
  });
  return out;
}
