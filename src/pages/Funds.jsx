import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import {
  funds, getPiStatusForUser, PI_STATUS, currentUser,
  getFundPortfolio, myFundOrders, myFundStatements,
  fundMonthsLabel, formatExactAmount, formatShares, convertToHKD,
  FUND_ORDER_STATUS,
} from '../mock/data';
import { useLang } from '../i18n';
import {
  HbButton, HbEmpty, HbList, HbNote, HbPill, HbRow, HbSheet, HbTabs,
} from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

// 基金域首页（2026-12-05）
//
// 基金不占底栏，但它是独立域：从财富页「基金产品 ›」或资金页「基金产品」进入，
// 左上返回财富（栈返回优先），底栏隐藏。
// 这一页只回答四件事：我持有多少 / 我能买什么 / 订单到哪 / 怎么对账。
// 两个签承载前两件，订单与对账合并成一个低频入口（弹层）。
//
// 页签状态写进 hash（#funds/holdings、#funds/products），从产品详情返回时
// 能回到原签；#funds 默认按有无持仓落点。
const HIGH_RISK = '高风险';
const sign = (v) => (v < 0 ? '−' : '+');
const formatNav = (v) => (Number.isFinite(Number(v)) ? Number(v).toFixed(4) : '—');
// 8-10% → 8–10%（区间号用 en dash，中英文都通）
const prettyReturn = (v) => String(v).replace(/(\d)-(\d)/g, '$1–$2');

// 产品分组（2026-12-06）：按「资金用途 + 风险递进」分三段，数据维度用现有 f.type。
// 货基单列有实质理由——T+0、无锁定、1 万起投，条款结构与其他产品完全不同；
// 渠道（自营 / 代销）不参与分组：那是销售身份，不是投资策略（页面也不再打渠道标签）。
const FUND_GROUPS = [
  { key: 'cash', label: '现金管理', types: ['货币市场'] },
  { key: 'income', label: '固定收益', types: ['固定收益'] },
  { key: 'growth', label: '多策略与主题', types: ['多策略', '另类投资', '权益投资'] },
];
const RISK_ORDER = ['低风险', '中低风险', '中风险', '中高风险', '高风险'];
const riskRank = (v) => {
  const i = RISK_ORDER.indexOf(v);
  return i < 0 ? RISK_ORDER.length : i;
};
// 组内按风险低→高，同风险按起投额升序（6 只产品一屏可扫，不做筛选器）。
// 起投额先折 HKD 再比：美元份额的 13 万不能按数字大小排到 100 万港币前面。
function groupFunds(list) {
  return FUND_GROUPS
    .map(g => ({
      ...g,
      items: list
        .filter(f => g.types.includes(f.type))
        .sort((a, b) => riskRank(a.riskLevel) - riskRank(b.riskLevel)
          || convertToHKD(a.minInvestment || 0, a.currency?.[0] || 'HKD')
            - convertToHKD(b.minInvestment || 0, b.currency?.[0] || 'HKD')),
    }))
    .filter(g => g.items.length > 0);
}

// 起投额按语言格式化：中文「HK$ 100万」与 fundSize 的「HK$ 2.4亿」同款，英文「HK$100M」
// 与字典里 fundSize 的英文值同款。直接用 toLocaleString 会在 1/3 列宽里折成两行。
function formatMinInvestment(amount, lang, unitWan, currency = 'HKD') {
  const sym = String(currency).toUpperCase() === 'USD' ? 'US$' : 'HK$';
  if (lang === 'en') {
    if (amount % 100000 === 0) return `${sym}${amount / 1000000}M`;
    return `${sym}${amount.toLocaleString('en-US')}`;
  }
  return amount % 10000 === 0 ? `${sym} ${amount / 10000}${unitWan}` : `${sym} ${amount.toLocaleString('en-US')}`;
}

// 持仓状态只给一个最需要知道的结论：赎回中 > 可赎回 > 锁定期 > 持有中。
// 部分锁定 + 部分可赎回时显示「可赎回」，锁定明细留在详情页，不在列表里拆两行。
function statusOf(row, t) {
  if ((row.frozenShares || 0) > 0) return { label: t('赎回中'), tone: 'warn' };
  const info = row.redeemInfo || {};
  if ((info.redeemable || 0) > 0) return { label: t('可赎回'), tone: 'ok' };
  if ((info.locked || 0) > 0) {
    return {
      label: info.earliestUnlock ? `${t('锁定期至')} ${String(info.earliestUnlock).slice(0, 7)}` : t('锁定期内'),
      tone: 'muted',
    };
  }
  return { label: t('持有中'), tone: 'plain' };
}

export default function Funds({ tab: tabProp, navigate, replaceNavigate, goBack }) {
  const { t, lang } = useLang();
  const [sheetOpen, setSheetOpen] = useState(false);
  const headRef = useRef(null);

  // 两签吸顶要落在 detailbar 下沿：高度随语言/字号变化，用实测值写 --hb-fund-head
  // （探索页 --hb-sticky-h 同款做法；不写死 78px，避免繁英切换后页签压住标题）。
  useEffect(() => {
    const el = headRef.current;
    const root = el?.parentElement;
    if (!el || !root) return undefined;
    const sync = () => root.style.setProperty('--hb-fund-head', `${el.offsetHeight}px`);
    sync();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const p = getFundPortfolio();
  const piOk = getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  const hasHoldings = p.rows.length > 0;
  const products = piOk ? funds.filter(f => f.status === 'open') : [];
  const productGroups = groupFunds(products);
  const heldFundIds = new Set(p.rows.map(r => r.fundId));

  const orders = myFundOrders();
  const pendingOrders = orders.filter(o => o.status === FUND_ORDER_STATUS.PENDING);
  const pendingSubscribeHKD = pendingOrders
    .filter(o => o.type === 'subscribe')
    .reduce((sum, o) => sum + convertToHKD(Number(o.amount) || 0, o.currency || 'HKD'), 0);
  const pendingRedeemHKD = p.pendingRedeemHKD || 0;
  const statements = myFundStatements();

  // 非 PI / 过期 PI（2026-12-06）：产品页签不出现，只保留持仓服务面。
  // 没有持仓时连页签都不排，直接给一张「专业投资者服务」入口卡。
  const defaultTab = !piOk || hasHoldings ? 'holdings' : 'products';
  const tab = tabProp === 'holdings' || tabProp === 'products'
    ? (piOk ? tabProp : 'holdings')
    : defaultTab;
  const tabItems = piOk
    ? [
      { key: 'holdings', label: t('持仓') },
      { key: 'products', label: t('产品') },
    ]
    : (hasHoldings ? [{ key: 'holdings', label: t('持仓') }] : []);
  const onTab = (key) => {
    if (key === tab) return;
    if (!piOk && key === 'products') return;
    // 页签是同一页的视图切换：走 replace，不压导航栈，返回键才恒定回上一级
    const to = key === 'products' ? '#funds/products' : '#funds/holdings';
    if (typeof replaceNavigate === 'function') replaceNavigate(to);
    else navigate(to);
  };

  const pnlPct = p.costHKD > 0 ? (p.pnlHKD / p.costHKD) * 100 : 0;
  const pnlDown = p.pnlHKD < 0;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky" ref={headRef}>
          <div className="hb-detailbar">
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ margin: 0 }}>{t('基金')}</h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <section className="hb-pfolio hb-fund-hero" aria-label={t('基金资产（HKD）')}>
            <div className="hb-pfolio-k">{t('基金资产（HKD）')}</div>
            <div className="hb-pfolio-v">{formatExactAmount(p.marketValueHKD)}</div>
            <div className={`hb-pfolio-pnl${pnlDown ? ' is-down' : ''}`}>
              <strong className={pnlDown ? 'hb-amount-neg' : 'hb-amount-pos'}>
                {sign(p.pnlHKD)}{formatExactAmount(Math.abs(p.pnlHKD))}
              </strong>
              <span>{t('累计收益')} · {sign(pnlPct)}{Math.abs(pnlPct).toFixed(2)}%</span>
            </div>
            <div className="hb-fund-navdate">
              {p.latestNavDate ? (
                <>
                  <span>{t('净值更新至')} {String(p.latestNavDate).slice(0, 10)}</span>
                  <span>{t('以各基金公布为准')}</span>
                </>
              ) : t('净值待公布')}
            </div>
          </section>

          <div className="hb-fund-quick">
            <div className="hb-fund-quick-cell">
              <span className="hb-fund-quick-k">{t('买入待确认')}</span>
              <b className="hb-fund-quick-v">{formatExactAmount(pendingSubscribeHKD)}</b>
            </div>
            <div className="hb-fund-quick-cell">
              <span className="hb-fund-quick-k">{t('赎回中')}</span>
              <b className="hb-fund-quick-v">{formatExactAmount(pendingRedeemHKD)}</b>
            </div>
            <button type="button" className="hb-fund-quick-cell is-action" onClick={() => setSheetOpen(true)}>
              <span className="hb-fund-quick-k">{t('交易与对账')}</span>
              <b className="hb-fund-quick-go">{t('订单')} · {t('对账单')} ›</b>
            </button>
          </div>

          {/* 资产总览属于账户级事实，两签都要看得到，因此放在页签上方（2026-12-06 标注）；
              页签自身吸顶在 detailbar 下沿，滚动列表时仍可切换。 */}
          {tabItems.length > 0 ? (
            <div className="hb-fund-tabbar">
              <HbTabs items={tabItems} value={tab} onChange={onTab} ariaLabel={t('基金视图')} />
            </div>
          ) : null}

          {tab === 'holdings' ? (
            p.rows.length > 0 ? (
              <>
                {!piOk ? (
                  <HbNote>
                    {t('产品页与申购已暂停；持仓、对账单与赎回不受影响。')}
                  </HbNote>
                ) : null}
                <h2 className="hb-h2 hb-sec-h">{t('持有基金')}<em>{p.rows.length}</em></h2>
                <div className="hb-pholdlist">
                  {p.rows.map((row) => {
                    const st = statusOf(row, t);
                    const rowPct = row.costAmount > 0 ? (row.pnl / row.costAmount) * 100 : 0;
                    // 非 PI / 过期：不能进产品详情（营销面），直接去赎回页（服务面）。
                    const open = () => navigate(piOk ? `#fund/${row.fundId}` : `#fund-redeem/${row.id}`);
                    return (
                      <div
                        key={row.id}
                        className="hb-phold"
                        role="button"
                        tabIndex={0}
                        onClick={open}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault();
                            open();
                          }
                        }}
                        aria-label={`${t(row.fundName)} ${t('查看详情')}`}
                      >
                        <div className="hb-phold-top">
                          <span className="hb-phold-name">{t(row.fundName)}</span>
                          <span className="hb-phold-shares">{formatShares(row.shares)} {t('份')}</span>
                        </div>
                        <div className="hb-phold-row">
                          <span className="hb-phold-value">{formatExactAmount(row.marketValue)}</span>
                          <span className={`hb-phold-pnl${row.pnl < 0 ? ' is-down' : ''}`}>
                            {sign(row.pnl)}{formatExactAmount(Math.abs(row.pnl))}
                            {' '}({sign(rowPct)}{Math.abs(rowPct).toFixed(2)}%)
                          </span>
                        </div>
                        <div className="hb-phold-note">
                          <span>
                            {t('净值')} {formatNav(row.nav)} · {row.navDate ? String(row.navDate).slice(5) : t('待公布')}
                          </span>
                          <span className="hb-fund-status"><HbPill tone={st.tone}>{st.label}</HbPill></span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : !piOk ? (
              /* 非 PI / 过期且无持仓：不摆空持仓卡，直接给服务说明与认证入口。
                 产品名称、净值与费率都不出现在公开层。 */
              <div className="hb-fund-pi">
                <HbNote>
                  {t('基金产品、净值、费率与申购仅向已确认的专业投资者提供。')}
                </HbNote>
                <HbButton variant="outline" onClick={() => navigate('#pi-services')}>
                  {t('了解专业投资者服务')}
                </HbButton>
              </div>
            ) : (
              <HbEmpty
                title={t('暂无基金持仓')}
                hint={t('完成一笔申购并经财务确认后，份额会显示在这里')}
              >
                <HbButton variant="outline" onClick={() => onTab('products')}>
                  {t('去看产品')}
                </HbButton>
              </HbEmpty>
            )
          ) : (
            <div className="hb-fund-products">
              {!piOk ? (
                <div className="hb-fund-pi">
                  <HbNote>{t('需完成专业投资者（PI）认证后方可查看并申购基金产品')}</HbNote>
                  <HbButton variant="outline" onClick={() => navigate('#pi-services')}>{t('了解专业投资者服务')}</HbButton>
                </div>
              ) : (
                <>
                  {productGroups.map(g => (
                    <section key={g.key} className="hb-fund-group">
                      <h2 className="hb-h2 hb-sec-h">{t(g.label)}<em>{g.items.length}</em></h2>
                      {g.items.map(f => (
                        <button
                          key={f.id}
                          className="p-funds-card"
                          onClick={() => navigate(`#fund/${f.id}`)}
                          aria-label={`${t(f.name)} · ${t('查看详情')}`}
                        >
                          <span className="p-funds-card-head">
                            <span className="p-funds-card-name" title={t(f.name)}>{t(f.name)}</span>
                            {heldFundIds.has(f.id) && <span className="p-funds-card-held">{t('已持有')}</span>}
                            <ChevronRight size={16} />
                          </span>

                          <span className="p-funds-card-return">
                            <span className="p-funds-card-rate">
                              <span className="p-funds-card-return-value">{prettyReturn(t(f.returnValue))}</span>
                              <span className={f.riskLevel === HIGH_RISK ? 'p-funds-card-risk is-high' : 'p-funds-card-risk'}>
                                {t(f.riskLevel)}
                              </span>
                            </span>
                            <span className="p-funds-card-return-label">{t(f.returnLabel)} · {t(f.returnNote)}</span>
                          </span>

                          <span className="p-funds-card-facts">
                            <span className="p-funds-card-fact">
                              <span className="p-funds-card-fact-k">{t('锁定期')}</span>
                              <span className="p-funds-card-fact-v">{fundMonthsLabel(f.lockMonths, t, t('无锁定'))}</span>
                            </span>
                            <span className="p-funds-card-fact">
                              <span className="p-funds-card-fact-k">{t('起投')}</span>
                              <span className="p-funds-card-fact-v">
                                {formatMinInvestment(f.minInvestment, lang, t('万'), f.navMeta?.currency || 'HKD')}
                              </span>
                            </span>
                          </span>
                        </button>
                      ))}
                    </section>
                  ))}
                  {products.length === 0 && <HbEmpty title={t('暂无基金')} />}
                </>
              )}
            </div>
          )}

          <p className="hb-fund-foot">
            {t('基金由其管理人发行与管理，管理人及销售安排见各产品详情。投资有风险，过往业绩不代表未来表现。')}
          </p>
        </div>
      </div>

      <HbSheet open={sheetOpen} title={t('交易与对账')} onClose={() => setSheetOpen(false)}>
        <HbList>
          <HbRow
            label={t('订单记录')}
            sub={`${orders.length} ${t('笔订单')}`}
            value={pendingOrders.length > 0 ? <HbPill tone="gold">{t('待确认')} {pendingOrders.length}</HbPill> : null}
            chevron
            onClick={() => { setSheetOpen(false); navigate('#fund-orders'); }}
          />
          <HbRow
            label={t('对账单')}
            sub={`${statements.length} ${t('份对账单')}`}
            chevron
            onClick={() => { setSheetOpen(false); navigate('#fund-statements/trade'); }}
          />
        </HbList>
      </HbSheet>
    </div>
  );
}
