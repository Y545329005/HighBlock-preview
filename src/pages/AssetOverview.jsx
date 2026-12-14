import { useState } from 'react';
import {
  ArrowLeftRight, CalendarDays, ChevronRight, Coins, CreditCard, Eye, EyeOff, FileText, History, Lock,
} from 'lucide-react';
import {
  getFundPortfolio, cryptoModuleEnabled,
  getMandateSummaryForUser, cryptoPortfolioOf, hasAgreedDigitalAssets,
  convertToHKD, getProjectFundsInFlight, formatMoney,
  getMmfSweepQuote, mmfSweep, currentUser,
} from '../mock/data';
import { authNudgeState } from '../lib/accountStatus';
import { fmtCryptoExact } from '../components/CryptoBits';
import { useLang } from '../i18n';
import { isFeatureHidden, isFeatureLocked, featureEntry } from '../mock/features';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 资金（2026-12-06 F4 版）：一级导航第三格 = 所有的钱。
//
// 三段分工：探索 = 能投的；财富 = 已投的；资金 = 剩下的钱。
// 本页只回答「还有多少钱、能不能动」——不列持仓明细，也不放「另有持仓」的跨页数。
//
// F4 的定版：
//   ① 法币 / 数币用金额块内的小分段切换（不是页面级筛选）：只换弧线、图例、原币行与动作按钮，
//      宫格不随 tab 变。按钮跟随语境——法币入金走银行转账、数币充币走托管地址，
//      两条通道的页面与前置条件完全不同（2026-12-08 推翻 12-06「按钮不随 tab 变」）。
//   ② 两个 tab 同构：弧心总额（标签在弧内、数字上方）→ 三段图例 → 原币行。
//      数币按币种分段，颜色按金额降序轮换青瓷 / 天蓝 / 靛蓝。
//   ③ 数字资产宫格入口移除（探索页已可进），宫格剩 6 项 3×2；换汇接回为可用功能，
//      质押仍锁定，锁态改为图标右上角小锁角标，不再占一行副文案。
//   ④ 金额走 formatMoney：整数不显示 .00，真有分位才保留两位；单据/订单仍用
//      formatExactAmount。币种行用 HK$ / US$ 符号，不再写「币种」。
//
// 口径（不变）：可用 = 余额 − 冻结 − 认购在途；三档相加 = 法币现金总额。
// 数币总额 = 托管账户各币种折合 HKD 之和；委托账户（若开通）归在法币 tab。
const ARC_D = 'M 30 140 A 120 120 0 0 1 270 140';
const ARC_GAP = 0.6; // 分段之间留出的百分比缝隙（半圆弧约 1°）
const CASH_SIGN = { HKD: 'HK$', USD: 'US$', CNH: 'CN¥' };
// 数币弧的三段色：按折合金额降序轮换，不与币种品牌色绑定（橙在本项目是警示语义）
const CRYPTO_SEG = ['c1', 'c2', 'c3'];

export default function AssetOverview({ navigate }) {
  const { t } = useLang();
  const [hidden, setHidden] = useState(false);
  // null = 跟随数据落点：法币为 0 且数币有余额时默认看数币，避免先甩一个 0。
  const [tabPref, setTab] = useState(null);

  const p = getFundPortfolio();

  // PI 认证引导（2026-12-07）：出入金挂在 KYC 层（PI 挡销售不挡账户），但认购需要 PI。
  // KYC 已过、PI 未过的用户在标题下方给一行页面级提示，先读提示再进内容；
  // 分态与财富页空态同一份 authNudgeState 映射：审核中 → 查看进度，未提交/过期 → 去认证。
  const gate = authNudgeState(currentUser);
  const piHint = gate
    && (gate.target === '#kyc-pi' || gate.target === '#pi-submitted')
    ? {
        label: gate.target === '#pi-submitted'
          ? t('专业投资者认证审核中，通过后可将资金用于认购')
          : t('完成专业投资者认证后，可将资金用于认购'),
        target: gate.target,
        pending: gate.target === '#pi-submitted',
      }
    : null;

  // 委托账户：功能 hidden 时连金额一起收掉，只藏入口会让总额露出来却无处可点。
  const mandateHidden = isFeatureHidden('mandate');
  const mandate = mandateHidden
    ? { state: 'none', account: null, agreement: null, portfolio: null }
    : getMandateSummaryForUser();
  const mandateActive = !mandateHidden && mandate.state === 'active' && !!mandate.portfolio;

  // 数字资产：托管账户里的钱，属于资金但不是基金主体保管；未开通就不计入。
  const cryptoLocked = isFeatureLocked('crypto');
  const crypto = !cryptoLocked && cryptoModuleEnabled && hasAgreedDigitalAssets() ? cryptoPortfolioOf() : null;

  // 法币总额 = 现金（+ 委托账户，若开通）。数字资产单独成 tab，不再并入这个数。
  const cashTotalHKD = p.cashHKD + (mandateActive ? mandate.portfolio.totalHKD : 0);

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

  // 法币分段：可用 / 冻结 / 在途（+ 委托，若开通）。
  const fiatSegments = [
    { key: 'avail', label: t('可用'), value: cashAvailableHKD },
    { key: 'frozen', label: t('冻结'), value: p.frozenHKD },
    { key: 'inflight', label: t('认购在途'), value: inFlightHKD },
    ...(mandateActive ? [{ key: 'mandate', label: t('委托账户'), value: mandate.portfolio.totalHKD }] : []),
  ];

  // 数币分段：按折合金额降序，图例直接用币种代码，原币行给数量。
  const cryptoRows = crypto ? [...crypto.rows].sort((a, b) => b.hkd - a.hkd) : [];
  const cryptoSegments = cryptoRows.map((r, i) => ({
    key: CRYPTO_SEG[i % CRYPTO_SEG.length],
    label: r.code,
    value: r.hkd,
    row: r,
  }));

  // 2026-12-10：加「全部」分段，汇总法币 + 数币（都折 HKD）。
  // 2026-12-10 修正：没有数币余额时不排「全部」——它与「法币」读的是同一份数据，
  // 点下去弧线、图例、总额全都不变，会被读成「点了没反应」（用户标注）。
  const cryptoTotalHKD = crypto ? crypto.totalHKD : 0;
  const hasCryptoBalance = cryptoTotalHKD > 0;
  const allSegments = [...fiatSegments, ...cryptoSegments].filter(s => s.value > 0);
  const defaultTab = cashTotalHKD > 0 && hasCryptoBalance
    ? 'all'
    : (cashTotalHKD === 0 && crypto ? 'crypto' : 'fiat');
  // 选过「全部」但数币已清零（卖光 / 未签协议）时回落默认签：
  // 否则三枚只剩两枚，没有任何一枚是选中态。
  const tab = !tabPref || (tabPref === 'all' && !hasCryptoBalance) ? defaultTab : tabPref;
  const isAll = tab === 'all';
  const isCrypto = tab === 'crypto';
  const assetTabs = [
    ...(hasCryptoBalance ? [{ key: 'all', label: t('全部') }] : []),
    { key: 'fiat', label: t('法币') },
    { key: 'crypto', label: t('数币') },
  ];
  const segments = isAll ? allSegments : isCrypto ? cryptoSegments : fiatSegments;
  const total = isAll ? cashTotalHKD + cryptoTotalHKD : isCrypto ? cryptoTotalHKD : cashTotalHKD;

  // 累计起点用于 strokeDashoffset；百分比保留两位，同 tab 内各段相加到 100%。
  let acc = 0;
  const arcs = segments.map((s) => {
    const pct = total > 0 ? (s.value / total) * 100 : 0;
    const item = { ...s, pct, start: acc };
    acc += pct;
    return item;
  });

  // 图例每行 3 列；委托开通后法币会变 4 段，第二行另起一网格。
  const legendRows = [];
  for (let i = 0; i < arcs.length; i += 3) legendRows.push(arcs.slice(i, i + 3));

  const mask = '••••';
  const pledgeLocked = isFeatureLocked('pledge');
  // 数法转换入口（2026-12-10 自查补）：此前只能从 Web3 钱包/提币页进，资金页数币段没有入口。
  const convertEntry = featureEntry('convert', '#convert');
  // 闲置资金（2026-12-06）：入口放宫格之前——它是「现金还能做什么」的第一顺位，
  // 而不是同一层级的工具箱。数字是「本次可扫入」，不是账户余额。
  const mmfQuote = getMmfSweepQuote();

  // 6 项宫格：3×2；入金 / 出金不在这里，单独一行主行动。
  // 数字资产入口已移除（探索页有），换汇接回为可用，质押保留锁态。
  // 顺序（2026-12-06）：可用的前置、锁定的后移——换汇在质押之前。
  const gridItems = [
    { key: 'tx', Icon: History, label: t('资金明细'), tone: 'blue', hash: '#transactions' },
    { key: 'cards', Icon: CreditCard, label: t('银行户口'), tone: 'teal', hash: '#bank-cards' },
    { key: 'stmt', Icon: FileText, label: t('结单'), tone: 'indigo', hash: '#fund-statements' },
    { key: 'cal', Icon: CalendarDays, label: t('日历'), tone: 'sky', hash: '#calendar/cash/asset' },
    { key: 'fx', Icon: ArrowLeftRight, label: t('换汇'), tone: 'blue', hash: '#exchange' },
    {
      key: 'pledge',
      Icon: Lock,
      label: t('质押额度'),
      tone: 'indigo',
      hash: pledgeLocked ? '#coming-soon/pledge' : '#pledge',
      locked: pledgeLocked,
    },
  ];

  return (
    <div className="hb-app asset-overview-page">
      <div className="hb-page">
        <div className="asset-top">
          <h1 className="hb-display">{t('资金')}</h1>
        </div>

        {/* PI 引导行（2026-12-07）：页面级提示放标题正下方，不打断「金额 → 动作」主线 */}
        {piHint ? (
          <button
            type="button"
            className="hb-asset-pi-hint"
            aria-label={piHint.label}
            onClick={() => navigate(piHint.target)}
          >
            <Lock size={13} aria-hidden="true" />
            <span>{piHint.label}</span>
            <ChevronRight size={14} className="hb-asset-pi-go" aria-hidden="true" />
          </button>
        ) : null}

        <section className="asset-bal">
          <div className="asset-tools">
            <div className={`asset-tabs asset-tabs--${assetTabs.length}`} role="tablist">
              {assetTabs.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.key}
                  onClick={() => setTab(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {total > 0 ? (
              <button
                type="button"
                className="asset-eye"
                aria-label={hidden ? t('显示金额') : t('隐藏金额')}
                aria-pressed={hidden}
                onClick={() => setHidden(v => !v)}
              >
                {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            ) : null}
          </div>

          {isCrypto && !crypto ? (
            <div className="asset-crypto-empty">
              {cryptoLocked ? t('数字资产托管尚未开放') : t('数字资产托管尚未开通')}
            </div>
          ) : total === 0 ? (
            <div className="asset-zero">
              <span className="asset-zero-k">{t(isCrypto ? '还没有数币余额' : '还没有资金余额')}</span>
              <span className="asset-zero-p">
                {t(isCrypto ? '充值后即可显示余额与估值。' : '入金后即可开始配置，资金构成会在这里显示。')}
              </span>
            </div>
          ) : (
            <>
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
                  <span className="asset-arc-lbl">
                    {t(isAll ? '总资产（折合 HKD）' : isCrypto ? '数币总额（折合 HKD）' : '资金总额（折合 HKD）')}
                  </span>
                  <span className="asset-arc-v">{hidden ? mask : formatMoney(total)}</span>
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
                      <span className="asset-lg-a">{hidden ? mask : formatMoney(a.value)}</span>
                    </div>
                  ))}
                </div>
              ))}

              {isCrypto ? (
                cryptoRows.length > 0 && (
                  <div className="asset-cur">
                    {hidden
                      ? mask
                      : cryptoRows.map(r => `${r.code} ${fmtCryptoExact(r.code, r.total)}`).join(' · ')}
                  </div>
                )
              ) : (
                <>
                  {cashSplit.length > 0 && (
                    <div className="asset-cur">
                      {hidden
                        ? mask
                        : cashSplit.map(c => `${CASH_SIGN[c.currency] || c.currency} ${formatMoney(c.available)}`).join(' · ')}
                    </div>
                  )}
                  {isAll && cryptoRows.length > 0 && (
                    <div className="asset-cur asset-cur--sub">
                      {hidden
                        ? mask
                        : cryptoRows.map(r => `${r.code} ${fmtCryptoExact(r.code, r.total)}`).join(' · ')}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>

        {isAll ? (
          <>
            <div className="hb-btnrow asset-cta">
              <HbButton onClick={() => navigate('#fund-operation/deposit')}>{t('入金')}</HbButton>
              <HbButton
                variant="outline"
                disabled={cashTotalHKD === 0}
                onClick={() => navigate('#fund-operation/withdraw')}
              >
                {t('出金')}
              </HbButton>
            </div>
            {crypto ? (
              <div className="hb-btnrow asset-cta asset-cta--sub">
                <HbButton variant="outline" onClick={() => navigate('#crypto-deposit')}>{t('充币')}</HbButton>
                <HbButton
                  variant="outline"
                  disabled={crypto.totalHKD === 0}
                  onClick={() => navigate('#crypto-withdraw')}
                >
                  {t('提币')}
                </HbButton>
              </div>
            ) : null}
          </>
        ) : isCrypto ? (
          crypto ? (
            <div className="hb-btnrow asset-cta">
              <HbButton onClick={() => navigate('#crypto-deposit')}>{t('充币')}</HbButton>
              <HbButton
                variant="outline"
                disabled={crypto.totalHKD === 0}
                onClick={() => navigate('#crypto-withdraw')}
              >
                {t('提币')}
              </HbButton>
            </div>
          ) : null
        ) : (
          <div className="hb-btnrow asset-cta">
            <HbButton onClick={() => navigate('#fund-operation/deposit')}>{t('入金')}</HbButton>
            <HbButton
              variant="outline"
              disabled={cashTotalHKD === 0}
              onClick={() => navigate('#fund-operation/withdraw')}
            >
              {t('出金')}
            </HbButton>
          </div>
        )}

        {convertEntry && (isAll || isCrypto) && crypto ? (
          <div className="asset-cta asset-cta--links">
            <button type="button" className="asset-linkbtn" onClick={() => navigate(convertEntry.hash)}>
              {t('数币兑换')}
              <span aria-hidden="true">›</span>
            </button>
          </div>
        ) : null}

        {cashTotalHKD > 0 ? (
          <button type="button" className="asset-sweep" onClick={() => navigate('#idle-cash')}>
            <span className="asset-sweep-ico" aria-hidden="true"><Coins size={18} /></span>
            <span className="asset-sweep-text">
              <b>{t('闲置资金')}</b>
              <span>{mmfSweep.enabled ? t('自动申购已开启') : t('自动申购货币基金')}</span>
            </span>
            <span className="asset-sweep-num">
              <span className="asset-sweep-k">{t('可扫入')}</span>
              <b>{hidden ? mask : formatMoney(mmfQuote.sweepable)}</b>
            </span>
            <ChevronRight size={15} className="asset-sweep-go" aria-hidden="true" />
          </button>
        ) : null}

        <div className="asset-grid">
          {gridItems.map(({ key, Icon, label, tone, hash, locked }) => (
            <button
              key={key}
              type="button"
              className={`asset-tile asset-tile--${tone}${locked ? ' is-locked' : ''}`}
              aria-label={locked ? `${label}，${t('即将上线')}` : undefined}
              onClick={() => navigate(hash)}
            >
              <span className="asset-tile-ico">
                <Icon size={18} />
                {locked && (
                  <i className="asset-lock-i" aria-hidden="true"><Lock size={8} /></i>
                )}
              </span>
              <span className="asset-tile-t">{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
