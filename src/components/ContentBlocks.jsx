import { normalizeToBlocks } from '../lib/contentBlocks';

// 内容块渲染（2026-12-14 试点）：块类型 → 现有版式映射，全部复用 kit.css 既有类，不新增视觉。
//   para    → .hb-analysis p（15px / 1.75，与旧形态 business 正文同款）
//   kv      → 现状 business 行（<p><strong>label</strong> value</p>）
//   bullets → .hb-bullets（短横列表，自带 margin:0，块间距这里补）
//   note    → .hb-bullets.hb-note-list（13px 灰口径说明，与 financialNotes 同款）
// 红线：一律 textContent 渲染（React 默认转义），禁止 dangerouslySetInnerHTML——
// AI 产出的内容不信任为标记；再上一道数据入口拦截见 lib/contentBlocks.js 的 MARKUP_RE。

export default function ContentBlocks({ value, L }) {
  const blocks = normalizeToBlocks(value);
  if (!blocks.length) return null;
  return (
    <div className="hb-analysis">
      {blocks.map((b, i) => {
        if (b.type === 'para') {
          const text = L(b);
          if (!text) return null;
          return <p key={i}>{text}</p>;
        }
        if (b.type === 'kv') {
          const label = L(b.label);
          const text = L(b.value);
          if (!text && !label) return null;
          return <p key={i}>{label ? <strong>{label}</strong> : null} {text}</p>;
        }
        if (b.type === 'bullets') {
          const items = (b.items || []).map((it) => L(it)).filter(Boolean);
          if (!items.length) return null;
          return (
            <ul key={i} className="hb-bullets" style={{ marginBottom: 'var(--hb-s3)' }}>
              {items.map((text, j) => <li key={j}>{text}</li>)}
            </ul>
          );
        }
        // note：单条口径说明，复用 financialNotes 的列表形态保持视觉一致
        const text = L(b);
        if (!text) return null;
        return (
          <ul key={i} className="hb-bullets hb-note-list" style={{ marginTop: 'var(--hb-s3)' }}>
            <li>{text}</li>
          </ul>
        );
      })}
    </div>
  );
}
