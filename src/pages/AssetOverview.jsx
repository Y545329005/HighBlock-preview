import { useState } from 'react';
import {
  Bitcoin, CalendarDays, CreditCard, Eye, EyeOff, FileText, History, MoreHorizontal, TrendingUp,
} from 'lucide-react';
import {
  getFundPortfolio, cryptoModuleEnabled,
  getMandateSummaryForUser, cryptoPortfolioOf, hasAgreedDigitalAssets,
  convertToHKD, getProjectFundsInFlight, formatExactAmount,
} from '../mock/data';
import { useLang } from '../i18n';
import { isFeatureHidden, isFeatureLocked } from '../mock/features';
import { HbButton, HbList, HbRow, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 资金（2026-12-05 F2 版）：一级导航第三格 = 所有的钱。
//
// 三段分工：探索 = 能投的；财富 = 已投的；资金 = 剩下的钱。
// 本页只回答「还有多少钱、能不能动」——不列持仓明细，也不放「另有持仓」的跨页数
// （财富就在底栏第二格，同一目的地不需要第二个入口）。
//
// F2 与 F1 的差别：
//   ① 删除右上「94% 可立即动用」：它就是可用占比，弧线图例已经给出，同一页说两遍。
//   ② 长条改为 180° 半圆弧：可用 / 冻结 / 在途按金额分段，总额放弧心；
//      图例给两位小数百分比 + 精确金额，百分比能相加到 100%。
//   ③ 账户与服务由条形行改为 3×2 宫格：主行动仍是入金 / 出金两枚按钮，
//      数字资产直接露出（锁定态灰显），基金产品占一格（无持仓用户的产品入口），
//      日历 / 质押 / 换汇收进「更多服务」弹层。
//
// 口径（不变）：可用 = 余额 − 冻结 − 认购在途；三档相加 = 现金总额。
const ARC_D = 'M 30 140 A 120 120 0 0 1 270 140';
const ARC_GAP = 0.6; // 分段之间留出的百分比缝隙（半圆弧约 1°）

export default function AssetOverview({ navigate }) {
  const { t } = useLang();
  const [hidden, setHidden] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  const p = getFundPortfolio();

  // 委托账户：功能 hidden 时连金额一起收掉，只藏入口会让总额露出来却无处可点。
  const mandateHidden = isFeatureHidden('mandate');
  const mandate = mandateHidden
    ? { state: 'none', account: null, agreement: null, portfolio: null }
    : getMandateSummaryForUser();
  const mandateActive = !mandateHidden && mandate.state === 'active' && !!mandate.portfolio;

  // 数字资产：托管账户里的钱，属于资金但不是基金主体保管；未开通就不计入。
  const cryptoLocked = isFeatureLocked('crypto');
  const crypto = !cryptoLocked && cryptoModuleEnabled && hasAgreedDigitalAssets() ? cryptoPortfolioOf() : null;

  // 资金总额 = 现金 + 数字资产（+ 委托账户，若开通）。持仓不在这一页。
  const cashTotalHKD = p.cashHKD
    + (crypto ? crypto.totalHKD : 0)
    + (mandateActive ? mandate.portfolio.totalHKD : 0);

  // 认购在途（2026-12-05）：签约即占用可用余额，确权才扣款。
  // 本页必须与认购页的「可用余额」同口径，否则同一笔钱在两页是两个数。
  const projectInFlight = getProjectFundsInFlight();
  const inFlightHKD = ['HKD', 'USD', 'CNY']
    .reduce((s, c) => s + convertToHKD(projectInFlight[c] || 0, c), 0);
  const cashAvailableHKD = Math.max(0, p.availableHKD - inFlightHKD);

  // 币种构成：按币种扣掉该币种的认购在途，否则这一行合计会比「可用」多出在途那一块。
  // 钱包人民币键沿用 CNH，认购单用 CNY——换算前先归一，别让在途落在不存在的键上。
  const cashSplit = p.cash
    .map(c => ({
      ...c,
      available: Math.max(0, c.available - (projectInFlight[c.currency === 'CNH' ? 'CNY' : c.currency] || 0)),
    }))
    .filter(c => c.available > 0);

  // 弧线分段：可用 / 冻结 / 在途（+ 数字资产 / 委托，若开通）。
  const segments = [
    { key: 'avail', label: t('可用'), value: cashAvailableHKD },
    { key: 'frozen', label: t('冻结'), value: p.frozenHKD },
    { key: 'inflight', label: t('认购在途'), value: inFlightHKD },
    ...(crypto ? [{ key: 'crypto', label: t('数字资产'), value: crypto.totalHKD }] : []),
    ...(mandateActive ? [{ key: 'mandate', label: t('委托账户'), value: mandate.portfolio.totalHKD }] : []),
  ];

  // 累计起点用于 strokeDashoffset；百分比保留两位，三档能相加到 100%。
  let acc = 0;
  const arcs = segments.map((s) => {
    const pct = cashTotalHKD > 0 ? (s.value / cashTotalHKD) * 100 : 0;
    const item = { ...s, pct, start: acc };
    acc += pct;
    return item;
  });

  const moreLocked = 1 + (isFeatureLocked('pledge') ? 1 : 0); // 换汇固定 ComingSoon，质押看 features
  const mask = '••••';

  // 图例每行 3 列；数字资产 / 委托开通后会变 4–5 段，第二行另起一网格，避免撑出第 4 列。
  const legendRows = [];
  for (let i = 0; i < arcs.length; i += 3) legendRows.push(arcs.slice(i, i + 3));

  const go = (hash) => {
    setMoreOpen(false);
    navigate(hash);
  };

  const gridItems = [
    { key: 'tx', Icon: History, label: t('资金流水'), hash: '#transactions' },
    { key: 'cards', Icon: CreditCard, label: t('银行卡'), hash: '#bank-cards' },
    { key: 'stmt', Icon: FileText, label: t('结单'), hash: '#fund-statements' },
    { key: 'funds', Icon: TrendingUp, label: t('基金产品'), hash: '#funds/products' },
    ...(cryptoModuleEnabled ? [{
      key: 'crypto',
      Icon: Bitcoin,
      label: t('数字资产'),
      hash: '#crypto',
      locked: cryptoLocked,
      sub: cryptoLocked ? t('即将上线') : '',
    }] : []),
    {
      key: 'more',
      Icon: MoreHorizontal,
      label: t('更多服务'),
      sub: `${moreLocked} ${t('项即将上线')}`,
      onClick: () => setMoreOpen(true),
    },
  ];

  return (
    <div className="hb-app asset-overview-page">
      <div className="hb-page">
        <div className="asset-top">
          <h1 className="hb-display">{t('资金')}</h1>
        </div>

        <section className="asset-bal">
          <div className="asset-bal-head">
            <span className="asset-bal-label">{t('资金总额（折合 HKD）')}</span>
            <button
              type="button"
              className="asset-eye"
              aria-label={hidden ? t('显示金额') : t('隐藏金额')}
              aria-pressed={hidden}
              onClick={() => setHidden(v => !v)}
            >
              {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>

          <div className="asset-arcwrap">
            <svg
              className={`asset-arc${hidden ? ' is-masked' : ''}`}
              viewBox="0 0 300 150"
              aria-hidden="true"
            >
              <path className="asset-arc-track" d={ARC_D} />
              {arcs.filter(a => a.pct > 0.4).map((a) => {
                const len = Math.max(a.pct - ARC_GAP, 0.4);
                return (
                  <path
                    key={a.key}
                    className={`asset-arc-seg asset-seg--${a.key}`}
                    d={ARC_D}
                    pathLength={100}
                    strokeDasharray={`${len} ${100 - len}`}
                    strokeDashoffset={-a.start}
                  />
                );
              })}
            </svg>
            <div className="asset-arc-c">
              <span className="asset-arc-v">{hidden ? mask : formatExactAmount(cashTotalHKD)}</span>
            </div>
          </div>

          {legendRows.map((row, i) => (
            <div className="asset-legend" key={i}>
              {row.map(a => (
                <div key={a.key} className="asset-lg">
                  <span className="asset-lg-k">
                    <i className={`asset-dot asset-seg--${a.key}`} aria-hidden="true" />
                    {a.label}
                  </span>
                  <b className="asset-lg-p">{hidden ? '—' : `${a.pct.toFixed(2)}%`}</b>
                  <span className="asset-lg-a">{hidden ? mask : formatExactAmount(a.value)}</span>
                </div>
              ))}
            </div>
          ))}

          {cashSplit.length > 0 && (
            <div className="asset-cur">
              {hidden
                ? `${t('币种')} ${mask}`
                : `${t('币种')} ${cashSplit.map(c => `${c.currency} ${formatExactAmount(c.available)}`).join(' · ')}`}
            </div>
          )}
        </section>

        <div className="hb-btnrow asset-cta">
          <HbButton onClick={() => navigate('#fund-operation/deposit')}>{t('入金')}</HbButton>
          <HbButton variant="outline" onClick={() => navigate('#fund-operation/withdraw')}>{t('出金')}</HbButton>
        </div>

        <div className="asset-grid">
          {gridItems.map(({ key, Icon, label, hash, locked, sub, onClick }) => (
            <button
              key={key}
              type="button"
              className={`asset-tile${locked ? ' is-locked' : ''}`}
              onClick={onClick || (() => navigate(hash))}
            >
              <span className="asset-tile-ico"><Icon size={19} /></span>
              <span className="asset-tile-t">{label}</span>
              <span className="asset-tile-s">{sub || ''}</span>
            </button>
          ))}
        </div>
      </div>

      <HbSheet open={moreOpen} title={t('更多服务')} onClose={() => setMoreOpen(false)}>
        <HbList plain>
          <HbRow label={t('日历')} sub={t('事项与现金流')} chevron onClick={() => go('#calendar/cash/asset')} />
          <HbRow
            label={t('质押额度')}
            value={isFeatureLocked('pledge') ? <span className="hb-pill">{t('即将上线')}</span> : undefined}
            chevron
            onClick={() => go(isFeatureLocked('pledge') ? '#coming-soon/pledge' : '#pledge')}
          />
          <HbRow
            label={t('换汇')}
            value={<span className="hb-pill">{t('即将上线')}</span>}
            chevron
            onClick={() => go('#coming-soon/fx')}
          />
        </HbList>
      </HbSheet>
    </div>
  );
}
