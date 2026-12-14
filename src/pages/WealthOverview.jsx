import { ArrowLeft } from 'lucide-react';
import { getPlatformOverview, getProjectPortfolio, getFundPortfolio, currentUser, formatMoney, formatExactAmount } from '../mock/data';
import { authNudgeState } from '../lib/accountStatus';
import { useLang } from '../i18n';
import { HbButton, HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 资产总览（2026-12-07）
//
// 财富页回答「已投的（项目 + 基金）」，资金页回答「剩下的钱（现金）」，
// 这一页回答唯一一个两页都回答不了的问题：合起来多少钱、多久能调动、放在哪、赚了多少。
// 因此它只放四块分析，不放持仓明细，也不复述现金构成：
//   ① 平台资产（现金 + 基金 + 项目）
//   ② 流动性阶梯（四档按「钱此刻是什么状态」拆，合计 = 总额）
//   ③ 资产分布（按主题归桶，环形图）
//   ④ 收益来源（项目市值变动 / 基金浮动盈亏 / 已发放分红 / 基金赎回收益）
//
// 口径全部来自 data.js 的 getPlatformOverview()；页面不自己归类、不自己算残差。
// 外部自报资产（二期）不在本页：所以标题是「平台资产」，不是「全景资产」。

const LADDER_COLOR = {
  available: 'var(--ov-teal)',
  redeemable: 'var(--ov-sky)',
  frozen: 'var(--ov-mist)',
  locked: 'var(--ov-slate)',
};
const BUCKET_COLOR = {
  cash: 'var(--ov-teal)',
  ai: 'var(--ov-blue)',
  'us-ipo': 'var(--ov-sky)',
  aerospace: 'var(--ov-violet)',
  multi: 'var(--ov-mist)',
  money: 'var(--ov-grey)',
  fixed: 'var(--ov-slate)',
  other: 'var(--ov-pale)',
};
const DONUT_GAP = 0.6;
const signed = (v, plus = false) => `${v < 0 ? '−' : (plus && v > 0 ? '+' : '')}${formatMoney(Math.abs(v))}`;

export default function WealthOverview({ navigate, goBack }) {
  const { t } = useLang();
  const ov = getPlatformOverview();
  // 认证兜底（2026-12-07）：入口行已在财富页按 !empty 隐藏，但深链仍能直进本页。
  // 「无持仓」（现金不算持仓）且认证未过的用户，四块分析一律不渲染，落认证空态——
  // 持仓判断与财富页 empty 同口径（项目 + 基金两个 rows）；PI 过期但有持仓则服务面保留。
  const hasHoldings = getProjectPortfolio().rows.length > 0
    || getFundPortfolio().rows.length > 0;
  const gate = authNudgeState(currentUser);
  const gateIsPi = gate && (gate.target === '#kyc-pi' || gate.target === '#pi-submitted');

  const ladderLabel = {
    available: t('立即可用'),
    redeemable: t('可赎回'),
    frozen: t('冻结与在途'),
    locked: t('锁定期内'),
  };
  const bucketLabel = {
    cash: t('现金'),
    ai: t('AI 与算力'),
    'us-ipo': t('美股 IPO'),
    aerospace: t('航空航天'),
    multi: t('多策略 FOF'),
    money: t('货币市场基金'),
    fixed: t('固定收益'),
    other: t('其他'),
  };
  const attrLabel = {
    project: t('项目市值变动'),
    'fund-nav': t('基金浮动盈亏'),
    dividend: t('已发放分红'),
    'fund-realized': t('基金赎回收益'),
  };
  // 未预置的赛道桶（sector:xxx）按赛道原文走词典；12 个赛道都有词条。
  const labelOf = (b) => bucketLabel[b.key] || t(b.label);
  const colorOf = (b) => BUCKET_COLOR[b.key] || 'var(--ov-pale)';

  // 环形图：pathLength=100 让 dasharray 直接等于百分比；每片留 0.6 的缝。
  let acc = 0;
  const segments = ov.distribution.map((b) => {
    const start = acc;
    acc += b.pct;
    return { ...b, start };
  });

  const header = (
    <div className="hb-detailbar">
      <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
        <ArrowLeft size={20} />
      </button>
      <span className="hb-detailbar-title">{t('资产总览')}</span>
    </div>
  );

  if (!(ov.totalHKD > 0)) {
    return (
      <div className="hb-app hb-overview">
        {header}
        <div className="hb-page">
          <HbEmpty
            title={t('还没有资产')}
            hint={t('入金或认购后，这里会显示资产总览')}
          />
        </div>
      </div>
    );
  }
  // 认证空态（2026-12-07）：有钱（现金）但没持仓、认证未过——总览的四块分析属于财富视图，
  // 不向未认证用户展开；文案与财富页空态同一份 gate 映射，分态兜底。
  if (!hasHoldings && gate) {
    return (
      <div className="hb-app hb-overview">
        {header}
        <div className="hb-page">
          <HbEmpty
            title={t(gateIsPi ? '完成专业投资者认证后开启资产总览' : '完成实名认证后开启资产总览')}
            hint={t('现金余额可在资金页查看')}
          />
          <HbButton block variant="action" onClick={() => navigate(gate.target)}>
            {t(gate.cta)}
          </HbButton>
        </div>
      </div>
    );
  }

  return (
    <div className="hb-app hb-overview">
      {header}
      <div className="hb-page">
        <section className="hb-wl-hero hb-ov-hero">
          <span className="hb-ov-rule" aria-hidden="true" />
          <span className="hb-wl-hero-k">{t('平台资产（HKD）')}</span>
          <strong className="hb-wl-hero-v">{formatMoney(ov.totalHKD)}</strong>
        </section>

        <h2 className="hb-h2">{t('流动性阶梯')}</h2>
        <section className="hb-ov-card">
          <div className="hb-ov-lbar" aria-hidden="true">
            {ov.ladder.map((s) => (
              <i
                key={s.key}
                style={{ flexGrow: s.pct, flexBasis: 0, background: LADDER_COLOR[s.key] }}
              />
            ))}
          </div>
          <div className="hb-ov-llegend">
            {ov.ladder.map((s) => (
              <div key={s.key}>
                <div className="hb-ov-leg-k">
                  <span className="hb-ov-dot" style={{ background: LADDER_COLOR[s.key] }} />
                  {ladderLabel[s.key]}
                </div>
                <div className="hb-ov-leg-v">{s.pct.toFixed(2)}%</div>
                <div className="hb-ov-leg-a">{formatExactAmount(s.value, 'HKD')}</div>
              </div>
            ))}
          </div>
        </section>

        <h2 className="hb-h2">{t('资产分布')}</h2>
        <section className="hb-ov-card">
          <div className="hb-ov-donut">
            <svg
              viewBox="0 0 140 140"
              width="140"
              height="140"
              role="img"
              aria-label={t('资产分布')}
            >
              <g transform="rotate(-90 70 70)" fill="none" strokeWidth="18">
                {segments.map((b) => (
                  <circle
                    key={b.key}
                    cx="70"
                    cy="70"
                    r="54"
                    pathLength="100"
                    stroke={colorOf(b)}
                    strokeDasharray={`${Math.max(0, b.pct - DONUT_GAP)} 100`}
                    strokeDashoffset={-(b.start + DONUT_GAP / 2)}
                  />
                ))}
              </g>
              <text x="70" y="74" textAnchor="middle" fontSize="12" fill="var(--hb-muted)">
                {t('平台资产')}
              </text>
            </svg>
          </div>
          <div className="hb-ov-dlegend">
            {ov.distribution.map((b) => (
              <div key={b.key}>
                <div className="hb-ov-dl-nm">
                  <span className="hb-ov-dot" style={{ background: colorOf(b) }} />
                  {labelOf(b)}
                </div>
                <div className="hb-ov-dl-v">
                  <b>{b.pct.toFixed(2)}%</b> · {formatExactAmount(b.value, 'HKD')}
                </div>
              </div>
            ))}
          </div>
        </section>

        {ov.attribution.length > 0 ? (
          <>
            <h2 className="hb-h2">{t('收益来源')}</h2>
            <section className={`hb-ov-card hb-ov-income${ov.pnl < 0 ? ' is-down' : ''}`}>
              <div className="hb-ov-ret-head">
                <span className="hb-ov-ret-k">{t('累计收益')}</span>
                <strong className="hb-ov-ret-v">{signed(ov.pnl, true)}</strong>
              </div>
              {ov.attribution.map((r) => (
                <div key={r.key} className="hb-ov-ret-row">
                  <b>{attrLabel[r.key]}</b>
                  <span>
                    {r.pct == null ? '' : `${r.pct.toFixed(2)}% · `}
                    <b className={r.value < 0 ? 'is-neg' : ''}>{signed(r.value)}</b>
                  </span>
                </div>
              ))}
            </section>
          </>
        ) : null}

        <p className="hb-ov-foot">{t('不构成投资建议')}</p>
      </div>
    </div>
  );
}
