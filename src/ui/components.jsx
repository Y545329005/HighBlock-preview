// APP 重做 · 基础组件（2026-12-01）
//
// 用法：页面根节点套一层 <div className="hb-app">，再从这里取组件。
// 未套 .hb-app 的页面读不到 hb-* token，颜色会回落到 :root 旧值——这是刻意设计，
// 让迁移可以一页一页来，未迁移页面像素不变。
//
// 纪律：APP 端不用 :hover / cursor:pointer（触屏无鼠标语义），按压反馈统一 :active。

import { useEffect, useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { openExternal } from '../lib';
import { useScrollLock } from './scrollLock';

export function HbButton({ children, variant = 'action', block = false, onClick, disabled, type = 'button', ariaLabel }) {
  const cls = `hb-btn hb-btn--${variant}${block ? ' hb-btn--block' : ''}`;
  return (
    <button type={type} className={cls} onClick={onClick} disabled={disabled} aria-label={ariaLabel}>
      {children}
    </button>
  );
}

export function HbCard({ children, flush = false, className = '' }) {
  return <section className={`hb-card${flush ? ' hb-card--flush' : ''}${className ? ` ${className}` : ''}`}>{children}</section>;
}

export function HbSectionHead({ title, meta, children }) {
  return (
    <div className="hb-sectionhead">
      <h2>{title}</h2>
      {meta != null && <small>{meta}</small>}
      {children}
    </div>
  );
}

export function HbPill({ children, tone = 'plain' }) {
  const cls = tone === 'plain' ? 'hb-pill' : `hb-pill hb-pill--${tone}`;
  return <span className={cls}>{children}</span>;
}

/** 页签：value 为当前 key，onChange(key)。横向可滚动，选中项才有金线下划线。
    fill：各栏等分（两项时各占一半），文字仍贴页边距——用于一级/二级切换。
    sub：二级页签（同一页里排在一级下面），小一号、深墨线、字重靠选中态区分。 */
export function HbTabs({ items, value, onChange, ariaLabel, fill = false, sub = false, compact = false }) {
  const listRef = useRef(null);
  // 选中项滚进视口（2026-12-02）：页签多到溢出时（消息通知 6 类），点最右那一项后它停在
  // 视口外，用户看不到自己选中了哪个。
  // 不用 scrollIntoView：它会滚动所有可滚祖先（包括页面本身），吸顶页签上会连带整页位移。
  // 这里只改页签条自身的 scrollLeft，纵向交还给页面。
  useEffect(() => {
    const box = listRef.current;
    const el = box?.querySelector('.hb-tab.is-on');
    if (!box || !el) return;
    const boxRect = box.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const delta = elRect.left - boxRect.left - (boxRect.width - elRect.width) / 2;
    box.scrollTo({ left: Math.max(0, box.scrollLeft + delta), behavior: 'smooth' });
  }, [value]);
  return (
    <div
      ref={listRef}
      className={`hb-tabs${fill ? ' hb-tabs--fill' : ''}${sub ? ' hb-tabs--sub' : ''}${compact ? ' hb-tabs--compact' : ''}`}
      role="tablist"
      aria-label={ariaLabel}
    >
      {items.map((it) => (
        <button
          key={it.key}
          role="tab"
          aria-selected={value === it.key}
          className={`hb-tab${value === it.key ? ' is-on' : ''}`}
          onClick={() => onChange(it.key)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** 列表行：整行可点；value 是右侧次要信息，chevron 只在真的会跳转时才给。 */
/* className 给单行状态（如退出登录的危险色），icon 给图标列表用，均不改变其余行式的默认外观；
   sub 是可选的第二行说明（设置页的「管理 GA / 通行密钥」这类，只有真要补信息时才用）。 */
export function HbRow({ icon, label, sub, value, onClick, chevron = false, ariaLabel, className }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`hb-listrow${className ? ` ${className}` : ''}`} onClick={onClick} aria-label={ariaLabel}>
      {icon ? <span className="hb-listrow-icon" aria-hidden="true">{icon}</span> : null}
      <span className="hb-listrow-label">
        {sub ? (
          <>
            <span className="hb-listrow-title">{label}</span>
            <span className="hb-listrow-sub">{sub}</span>
          </>
        ) : label}
      </span>
      {value != null && <span className="hb-listrow-value">{value}</span>}
      {chevron && <span className="hb-listrow-chevron" aria-hidden="true">›</span>}
    </Tag>
  );
}

export function HbList({ children, bare = false, plain = false }) {
  const cls = `hb-list${bare ? ' hb-list--bare' : ''}${plain ? ' hb-list--plain' : ''}`;
  return <div className={cls}>{children}</div>;
}

/** 事实格：2 列，1px 间隙即发丝线。items = [{ label, value }] */
/* 事实格：items 的 sub 是值下面的第二行（例如日期下面的时段）——
   两行同属一个事实，不拆成两格，也不塞进 label。 */
export function HbFacts({ items, className = '', empty = '—' }) {
  return (
    <dl className={`hb-facts${className ? ` ${className}` : ''}`}>
      {items.map((it) => (
        <div key={it.label} className={it.wide ? 'hb-facts-wide' : undefined}>
          <dt>{it.label}</dt>
          <dd>
            {it.value || empty}
            {it.sub ? <span className="hb-facts-sub">{it.sub}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function HbEmpty({ title, hint, children }) {
  return (
    <div className="hb-empty">
      {title && <strong>{title}</strong>}
      {hint}
      {children}
    </div>
  );
}

export function HbField({ label, value, onChange, placeholder, type = 'text', multiline = false, name }) {
  const id = `hb-f-${name || label}`;
  return (
    <label className="hb-field" htmlFor={id}>
      <span>{label}</span>
      {multiline ? (
        <textarea id={id} value={value} onChange={onChange} placeholder={placeholder} rows={3} />
      ) : (
        <input id={id} type={type} value={value} onChange={onChange} placeholder={placeholder} />
      )}
    </label>
  );
}

/** 底部弹层：mask 点击关闭，Esc 关闭交给调用方（保持与现有 BottomPicker 一致的行为）。 */
/* 底部弹层（2026-12-01 补动效）：进场从底部滑入 + 遮罩淡入，退场再滑下去。
   退场需要组件多留 200ms，否则 onClose 立刻卸载、看不到收起的动作——
   状态就三行：mounted（是否还挂在树上）、closing（正在退场）。 */
const SHEET_EXIT_MS = 200;

export function HbSheet({ open, title, onClose, children }) {
  const [mounted, setMounted] = useState(open);
  // 弹层打开期间锁住底层滚动（2026-12-02 P0-3）：iOS 上遮罩滑动会带着弹层与背景一起位移
  useScrollLock(mounted);

  useEffect(() => {
    if (open) {
      setMounted(true);
      return undefined;
    }
    if (!mounted) return undefined;
    const timer = setTimeout(() => setMounted(false), SHEET_EXIT_MS);
    return () => clearTimeout(timer);
  }, [open, mounted]);

  if (!mounted) return null;
  const closing = !open;
  return (
    <div
      className={`hb-sheet-mask hb-gate${closing ? ' is-closing' : ''}`}
      onClick={(e) => e.target === e.currentTarget && onClose?.()}
    >
      <div className="hb-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="hb-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="hb-sheet-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** 项目/路演封面：五套配色按序号取模；有图时压渐变，不依赖外链也能成立。
    bare：只留标题（列表卡片用）。图片内容不可控，压在图上的字越多越容易读不清，
    分类/角标/日期一并交给正文，图上只剩一句标题。 */
export function HbCover({ eyebrow, topRight, name, foot, accent = 1, large = false, small = false, bare = false, image, onClick, ariaLabel }) {
  const idx = ((Number(accent) - 1) % 5) + 1;
  const Tag = onClick ? 'button' : 'div';
  const cls = `hb-cover${large ? ' hb-cover--large' : ''}${small ? ' hb-cover--sm' : ''}${bare ? ' hb-cover--bare' : ''}${image ? ' hb-cover--art' : ''}`;
  return (
    <Tag className={cls} data-accent={idx} onClick={onClick} aria-label={ariaLabel}>
      {image ? <img className="hb-cover-art" src={image} alt="" loading="lazy" decoding="async" /> : null}
      <div className="hb-cover-body">
        {bare ? null : (
          <div className="hb-cover-top">
            <span>{eyebrow}</span>
            {/* 右上角原来固定写 HIGHBLOCK：封面上已经有品牌字标与大标题，
                这行字对读者零信息，却占掉窄卡唯一能放说明的位置（2026-12-02 反馈）。
                现在改成调用方给什么显示什么，不传就空着。 */}
            {topRight || null}
          </div>
        )}
        {/* 详情页封面是页面主标题（large），用 h1 保留语义；列表卡片用 p，避免一页多个 h1 */}
        {large ? <h1 className="hb-cover-name">{name}</h1> : <p className="hb-cover-name">{name}</p>}
        {!bare && foot ? <p className="hb-cover-foot">{foot}</p> : null}
      </div>
    </Tag>
  );
}

/* ===== 研究档案专用件（2026-12-01 · 项目模型重建） =====
   项目详情从「申购标的」变成「投研档案」后多出三类内容：标签—值行、来源链接组、融资表。
   三者的共同约束是长文本不可截断、文字要能点回原文。 */

/** 研究资料行：单列「标签—值」。值可长（一句话结论）、可带一个小注（披露日期/口径）。
    与 HbFacts 的分工：事实格放短值（何时/在哪，两列并排），这里放研究条目（读得完的一句）。 */
export function HbProfileRows({ items }) {
  return (
    <dl className="hb-prows">
      {items.map((it, i) => (
        <div key={`${it.label}-${i}`}>
          <dt>{it.label}</dt>
          <dd>
            {it.value || '—'}
            {it.note ? <span className="hb-prows-note">{it.note}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** 来源链接：每条结论后面都要能点回原文。走统一外部出口，不散落 target="_blank"。 */
export function HbSourceLinks({ links, title }) {
  if (!links || !links.length) return null;
  return (
    <div className="hb-srclinks" aria-label={title}>
      {links.map((l, i) => (
        <button key={`${l.url}-${i}`} type="button" onClick={() => openExternal(l.url)}>
          {l.label}
          {/* 外链给一枚小箭头：这行会跳出 App，和页内的「申请查看」不是同一类动作 */}
          <ExternalLink size={12} strokeWidth={2} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

/** 融资历史：左侧「轮次 / 投资方 / 时间」，右侧「金额 + 估值」。
    为什么不是三列：390 宽下三列各约 80px，「超過 3 億元人民幣」这种文本会被拆成
    「超過3億元人民 / 幣」。金额与估值本来就属于同一组的披露，叠在右列反而更好读。 */
export function HbFundTable({ rows, headers, caption }) {
  if (!rows || !rows.length) return null;
  return (
    <div className="hb-fundtable" role="table" aria-label={caption}>
      <div className="hb-fundtable-row hb-fundtable-head" role="row">
        {headers.map((h, i) => (
          <span key={h} role="columnheader" className={i === 0 ? '' : 'is-right'}>{h}</span>
        ))}
      </div>
      {rows.map((r, i) => (
        <div className="hb-fundtable-row" role="row" key={i}>
          <div className="hb-fundtable-round" role="cell">{r.round}</div>
          <div className="hb-fundtable-figures" role="cell">{r.figures}</div>
          {/* 补充说明单独占一行：右列只有 1/3 宽，长注会折成三行、左边却空着 */}
          {r.figuresNote ? (
            <div className="hb-fundtable-note" role="cell">{r.figuresNote}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** 筛选筹码：value 为当前值，onChange(value)。横向可滚动。 */export function HbChips({ items, value, onChange, ariaLabel }) {
  return (
    <div className="hb-filterbar" role="group" aria-label={ariaLabel}>
      {items.map((it) => (
        <button
          key={it.key}
          type="button"
          aria-pressed={value === it.key}
          className={`hb-chip${value === it.key ? ' is-on' : ''}`}
          onClick={() => onChange(it.key)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** 合规提示条：不是卡片，是一条带金线的说明。
    sub：降一级的免责句（主句说「谁能参加」，副句说「报名不等于什么」）。 */
export function HbNote({ children, sub }) {
  return (
    <div className="hb-note">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" />
        <path d="M9.5 12l1.8 1.8L15 10" />
      </svg>
      {sub ? (
        <div className="hb-note-body">
          <span className="hb-note-main">{children}</span>
          <span className="hb-note-sub">{sub}</span>
        </div>
      ) : (
        <span>{children}</span>
      )}
    </div>
  );
}

export function HbSticky({ eyebrow, title, right }) {
  return (
    <div className="hb-sticky">
      {eyebrow && <p className="hb-eyebrow">{eyebrow}</p>}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
        <h1 className="hb-display">{title}</h1>
        {right}
      </div>
    </div>
  );
}
