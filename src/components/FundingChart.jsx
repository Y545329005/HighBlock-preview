import { useState } from 'react';
import { useLang } from '../i18n';

// 融资走势图（2026-12-02 · 对齐附件的 #funding-chart）
//
// 附件给的是「估值 / 融資金額」双指标折线：x 轴按披露月份等距（不是真实时间轴），
// y 轴上界取 3 等分刻度（1/2/5/10 的整数倍），媒体报导的轮次画成虚线 + 空心点。
// 为什么不画真实时间轴：72 条档案里有的项目两轮相隔 1 个月、有的相隔 7 年，
// 按真实时间会把密集段压成一坨；等距折线回答的是「一轮比一轮高多少」，这才是读者要的。
//
// 只在有公开数值的轮次上出点（金额/估值任一有数）。一个点都不给就整块不渲染——
// 画一条没有点的坐标轴等于告诉读者「这家公司没有融资」。

const W = 360;
const LEFT = 48;
const RIGHT = 329;
// 数据点标注 11.5px（原来是 8px，缩小后约 7.6px，几乎读不出）
const TOP = 28;
const BOTTOM = 132;

// 金额单位：附件数据以「十億美元」记（值 122 = 1,220 億 = US$122bn）
function amountLabel(value, qualifier, lang, isAmount) {
  if (value == null) return '';
  const prefix = qualifier === 'approximate' ? (lang === 'en' ? '≈' : '約 ')
    : qualifier === 'lowerBound' ? (lang === 'en' ? '>' : '逾 ') : '';
  if (lang === 'en') {
    const n = value >= 1000 ? `${(value / 1000).toFixed(1)}tn` : `${Number(value.toFixed(2))}bn`;
    return `${prefix}${n}`;
  }
  const n = value >= 1000 ? `${(value / 100).toFixed(1)} 萬億` : `${Number((value * 10).toFixed(1))} 億`;
  return `${prefix}${n}${isAmount ? '' : ''}`;
}

function monthLabel(m) {
  if (!m) return '';
  const [y, mo] = String(m).split('-');
  return `${y}.${mo || '01'}`;
}

// 轴上的刻度值：中文按「億」记，英文按十億记
function tickLabel(value, lang) {
  if (lang === 'en') return `${Number(value.toFixed(2))}bn`;
  if (value >= 10000) return `${Number((value / 10000).toFixed(1))}萬億`;
  return `${Number(value.toFixed(1))}億`;
}

export default function FundingChart({ rounds, currency }) {
  const { t, lang } = useLang();
  const [metric, setMetric] = useState('valuation');

  const modes = [
    { key: 'valuation', label: t('估值') },
    { key: 'amount', label: t('融資金額') },
  ]
    .map((m) => ({
      ...m,
      points: (rounds || []).filter((r) => r.chartMonth && Number.isFinite(r[m.key])),
    }))
    .filter((m) => m.points.length > 0);

  if (!modes.length) return null;
  const active = modes.find((m) => m.key === metric) || modes[0];

  const unitScale = lang === 'en' ? 1 : 10;
  const highest = Math.max(...active.points.map((r) => r[active.key] * unitScale));
  const desired = highest > 0 ? highest / 3 : 1;
  const base = 10 ** Math.floor(Math.log10(desired));
  const step = [1, 2, 5, 10].map((v) => v * base).find((v) => v >= desired) || base;
  const axisMax = step * 3;

  const points = active.points.map((r, i, all) => ({
    key: `${r.date?.zh || i}`,
    x: all.length === 1 ? (LEFT + RIGHT) / 2 : LEFT + ((RIGHT - LEFT) * i) / (all.length - 1),
    y: BOTTOM - ((BOTTOM - TOP) * r[active.key] * unitScale) / axisMax,
    value: amountLabel(r[active.key], r[`${active.key}Qualifier`] || '', lang, active.key === 'amount'),
    date: monthLabel(r.chartMonth),
    reported: !!r.reported,
  }));

  const grid = [0, 1, 2, 3].map((i) => {
    const y = BOTTOM - ((BOTTOM - TOP) * i) / 3;
    return (
      <g key={i}>
        <line className="hb-fundchart-grid" x1={LEFT} y1={y} x2={RIGHT} y2={y} />
        <text className="hb-fundchart-tick" x={LEFT - 9} y={y} textAnchor="end" dominantBaseline="middle">
          {tickLabel(step * i, lang)}
        </text>
      </g>
    );
  });

  const lines = points.slice(1).map((p, i) => {
    const prev = points[i];
    return (
      <line
        key={p.key}
        className={`hb-fundchart-line${p.reported || prev.reported ? ' is-reported' : ''}`}
        x1={prev.x}
        y1={prev.y}
        x2={p.x}
        y2={p.y}
      />
    );
  });

  const marks = points.map((p) => (
    <g key={p.key} className={`hb-fundchart-point${p.reported ? ' is-reported' : ''}`}>
      <circle cx={p.x} cy={p.y} r="4.6" />
      <text className="hb-fundchart-value" x={p.x} y={p.y - 10} textAnchor="middle">{p.value}</text>
      <text className="hb-fundchart-date" x={p.x} y="156" textAnchor="middle">{p.date}</text>
    </g>
  ));

  const summary = `${active.label}　${t('有公开数值的轮次')}　${points.map((p) => `${p.date} ${p.value}`).join('　')}`;

  return (
    <figure className="hb-fundchart" aria-label={summary}>
      <div className="hb-fundchart-head">
        <span className="hb-fundchart-unit">{currency === 'USD' ? t('美元') : currency === 'CNY' ? t('人民幣') : currency === 'HKD' ? t('港元') : t('美元')}</span>
        {modes.length > 1 ? (
          <div className="hb-fundchart-switch" role="group" aria-label={t('融资曲线指标')}>
            {modes.map((m) => (
              <button
                key={m.key}
                type="button"
                aria-pressed={m.key === active.key}
                onClick={() => setMetric(m.key)}
              >
                {m.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <svg className="hb-fundchart-plot" viewBox={`0 0 ${W} 164`} role="img" aria-label={summary}>
        {grid}
        {lines}
        {marks}
      </svg>
      <figcaption>
        <span>{points.length === 1 ? t('一轮有公开数值') : t('有公开数值的轮次')}</span>
        {points.some((p) => p.reported) ? <span className="hb-fundchart-note">{t('空心点或虚线为媒体报道')}</span> : null}
      </figcaption>
    </figure>
  );
}
