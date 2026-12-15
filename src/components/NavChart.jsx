import { useState } from 'react';
import { useLang } from '../i18n';
import { HbEmpty } from '../ui/components';

// 内联 SVG 净值走势图（2026-10-28 基金改版，零第三方依赖）
// navSeries：makeNavSeries 生成的示意序列（起点 1.000，周频，末点=当前）
//
// 2026-10-28 详情页改版（对抗性审查后）：
// 1) 三个区间收益改成「分段控件」本身——上一版同时有「区间收益大数字」和 6M/1Y/成立以来三格，
//    同一个数在一屏里出现两次，且默认 1Y 与大数字完全重复。
// 2) 加日期轴：日期由「末点=当前 + 周频」倒推，不硬编码（写死日期会随时间腐坏）；
//    navMeta 缺 cadence 时退回纯净值轴，宁可不标也不标错。
// 3) 加区间基准虚线：只画折线没有参照，读者无法判断曲线从哪儿起算。
// 4) 2026-10-28 二轮（学富途「业绩走势」）：纵轴改百分比刻度，5 档均分（相对区间首点 = 0%），
//    比 NAV 轴好读。刻度文字**不能画进 svg**——图表用 preserveAspectRatio="none"，
//    svg 内文字会被横向拉伸；且 svg 内留白会随屏宽缩放在 0.97~1.09 之间漂移，与 HTML 对不齐。
//    因此刻度是独立的 HTML 栏，留白在 flex 布局层解决。
// 5) 2026-12-15 收益染色：曲线/面积/末点圆点按**当前激活区间**首尾涨跌染色
//    （涨 --hb-success-text / 跌 --hb-danger），推翻同日「视觉收口」的 data-blue 方案；
//    切区间即换色，与区间收益文字的 pos/neg 同一规则。
const DAY = 86400000;
const RANGES = [
  { key: '6M', n: 26, label: '近6月' },
  { key: '1Y', n: 52, label: '近1年' },
  { key: 'ALL', n: Infinity, label: '成立以来' },
];

// 折线/面积路径生成：points 归一到 [pad, w-pad]×[pad, h-pad] 坐标
export function navScale(points, w, h, pad = 4) {
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const step = (w - pad * 2) / (points.length - 1 || 1);
  return {
    x: (i) => pad + i * step,
    y: (v) => h - pad - ((v - min) / span) * (h - pad * 2),
  };
}

export function navPath(points, w, h, pad = 4) {
  const s = navScale(points, w, h, pad);
  return points.map((v, i) => `${s.x(i).toFixed(1)},${s.y(v).toFixed(1)}`);
}

const W = 300;
const H = 150;
const PAD = 6;
const TICKS = 3;   // 三档网格：足够读方向，不再用五条线压住曲线

const fmtYm = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// 区间收益取自详情页同一处口径（fundRangeReturns），这里只负责着色，不重算
// '—' 是「点数不足」的占位，不是正收益——不加这条会被涂成绿色
const signClass = (v) => (v == null || v === '—' ? '' : String(v).trim().startsWith('-') ? 'neg' : 'pos');

export default function NavChart({ navSeries, ranges, currency = 'HKD', cadence = 'weekly', lastNavDate = null }) {
  const { t } = useLang();
  const [range, setRange] = useState('1Y');
  const n = RANGES.find(r => r.key === range)?.n ?? 52;
  const series = Array.isArray(navSeries) ? navSeries : [];
  const pts = series.slice(-n);

  // 少于两个点画不出走势：单点会被 navScale 当成零跨度，图上只剩一个点，
  // 而区间收益三个格会全部显示「+0.0%」——那是假数据，不如直接说明还没有净值。
  if (pts.length < 2) {
    return (
      <div className="hb-navchart">
        <HbEmpty title={t('暂无净值走势')} hint={t('该产品还没有足够的净值记录，披露后在此展示。')} />
      </div>
    );
  }
  const first = pts[0];
  const last = pts[pts.length - 1];
  // 曲线方向随激活区间（2026-12-15 收益染色）：首尾涨绿跌红
  const up = last >= first;
  const scale = navScale(pts, W, H, PAD);
  const line = navPath(pts, W, H, PAD);

  // 纵轴：相对区间首点的百分比，5 档均分（与 y 线性对应，不需要凑整刻度）
  const pctOf = (v) => (v / first - 1) * 100;
  const yAt = (i) => PAD + (i * (H - PAD * 2)) / (TICKS - 1);
  const tickYs = Array.from({ length: TICKS }, (_, i) => yAt(i));
  const tickVals = tickYs.map(y => {
    // y → 值：y 与值线性反比，用首末点反解，避免再实现一遍归一化
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const span = max - min || 1;
    const v = min + ((H - PAD - y) / (H - PAD * 2)) * span;
    return pctOf(v);
  });

  // 日期轴：末点 = 最后一条净值的实际日期（navMeta.lastNavDate），逐点倒推 7 天。
  // 不能用 Date.now()：后台「追加净值」允许录入今天以前某天的净值，
  // 若图上永远标今天，录入日期与图上日期就对不上（图会替数据说谎）。
  // 日期轴只在已知频率下绘制；未知频率退回净值轴——宁可不标，也不标错
  const hasCadence = cadence === 'weekly' || cadence === 'monthly';
  const lastMs = lastNavDate ? new Date(`${lastNavDate}T00:00:00`).getTime() : NaN;
  const endMs = Number.isFinite(lastMs) ? lastMs : Date.now();
  // 日期轴按披露频率倒推。月频必须「逐月回退」而不是减 30 天：
  // 3 个点时 09-30 往前减两次 30 天得到 08-01 与 08-31，首末两个刻度会重复标成「2026-08」。
  const shiftMonths = (ms, n) => {
    const d = new Date(ms);
    const day = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() - n);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, lastDay));
    return d.getTime();
  };
  const monthsBack = (n) => shiftMonths(endMs, n);
  const startMs = cadence === 'monthly' ? monthsBack(pts.length - 1) : endMs - (pts.length - 1) * 7 * DAY;
  const midMs = cadence === 'monthly'
    ? monthsBack(Math.round((pts.length - 1) / 2))
    : endMs - Math.round((pts.length - 1) / 2) * 7 * DAY;
  const baseY = scale.y(first);

  return (
    <div className="hb-navchart">
      <div className="hb-navchart-ranges" role="group" aria-label={t('净值走势')}>
        {RANGES.map(r => (
          <button
            key={r.key}
            type="button"
            aria-pressed={range === r.key}
            className={`hb-navchart-range${range === r.key ? ' is-active' : ''}`}
            onClick={() => setRange(r.key)}
          >
            <span className="hb-navchart-range-label">{t(r.label)}</span>
            <span className={`hb-navchart-range-value ${signClass(ranges?.[r.key === '6M' ? 'm6' : r.key === '1Y' ? 'y1' : 'all'])}`}>
              {ranges?.[r.key === '6M' ? 'm6' : r.key === '1Y' ? 'y1' : 'all']}
            </span>
          </button>
        ))}
      </div>

      <div className="hb-navchart-chartrow">
        <div className="hb-navchart-yaxis" aria-hidden="true">
          {tickVals.map((v, i) => (
            <span key={i}>{`${v >= 0 ? '+' : ''}${v.toFixed(1)}%`}</span>
          ))}
        </div>
        <svg
          className="hb-navchart-svg"
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${t('净值走势')} ${t(RANGES.find(r => r.key === range)?.label || '')} ${first?.toFixed(3)} → ${last?.toFixed(3)} ${currency}`}
        >
          {tickYs.map((y, i) => (
            <line
              key={i}
              x1={0} x2={W} y1={y} y2={y}
              stroke="var(--hb-line)" strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          <line
            x1={0} x2={W} y1={baseY} y2={baseY}
            stroke="var(--hb-muted)" strokeWidth="1" strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
          <polygon points={`${PAD},${H - PAD} ${line.join(' ')} ${W - PAD},${H - PAD}`} fill={up ? 'var(--hb-success-soft)' : 'var(--hb-danger-soft)'} fillOpacity="0.55" stroke="none" />
          <polyline points={line.join(' ')} fill="none" stroke={up ? 'var(--hb-success-text)' : 'var(--hb-danger)'} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          <circle cx={scale.x(pts.length - 1)} cy={scale.y(last)} r="3" fill={up ? 'var(--hb-success-text)' : 'var(--hb-danger)'} />
        </svg>
      </div>

      <div className="hb-navchart-axis" aria-hidden="true">
        {hasCadence ? (
          <>
            <span>{fmtYm(startMs)}</span>
            <span>{fmtYm(midMs)}</span>
            <span>{fmtYm(endMs)}</span>
          </>
        ) : (
          <>
            <span>{first?.toFixed(3)}</span>
            <span>{last?.toFixed(3)}</span>
          </>
        )}
      </div>

      <p className="hb-navchart-note">{t('过往业绩不代表将来表现。')}</p>
    </div>
  );
}
