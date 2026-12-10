import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import DiscoverHeader from '../components/DiscoverHeader';
import {
  funds, getPiStatusForUser, PI_STATUS, currentUser,
  getFundPortfolio, myFundOrders, myFundStatements,
  fundMonthsLabel, formatExactAmount, formatShares, convertToHKD,
  FUND_ORDER_STATUS,
} from '../mock/data';
import { useLang } from '../i18n';
import {
  HbButton, HbEmpty, HbList, HbNote, HbPill, HbRow, HbSheet,
} from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

// 基金域首页（2026-12-05）
//
// 基金不占底栏，但它是独立域：从财富页「基金产品 ›」或资金页「基金产品」进入，
// 左上返回财富（栈返回优先），底栏隐藏。
// 探索段的「基金」= 货架（能投的），账户视图在 #funds/holdings（已投的）。
// 2026-12-10 撤掉「持仓 / 产品」两页签：探索里出现资产卡与持仓，与三段分工相矛盾；
// 货架顶部保留一行「持仓 N 只基金 ›」作为账户视图的唯一入口。
// 订单与对账仍是账户视图里的一个低频弹层。
const HIGH_RISK = '高风险';
const sign = (v) => (v < 0 ? '−' : '+');
const formatNav = (v) => (Number.isFinite(Number(v)) ? Number(v).toFixed(4) : '—');
// 8-10% → 8–10%（区间号用 en dash，中英文都通）
const prettyReturn = (v) => String(v).replace(/(\d)-(\d)/g, '$1–$2');

// 产品排序（2026-12-10）：只保留自营私募，货架小到不需要分组；
// 按目标回报降序（returnSort 是数值下界，展示仍用 returnValue），
// 并列时按风险低→高、起投额低→高兜底。起投额先折 HKD 再比。
const RISK_ORDER = ['低风险', '中低风险', '中风险', '中高风险', '高风险'];
const riskRank = (v) => {
  const i = RISK_ORDER.indexOf(v);
  return i < 0 ? RISK_ORDER.length : i;
};
const returnRank = (f) => {
  const n = Number(f.returnSort);
  if (Number.isFinite(n)) return n;
  const m = String(f.returnValue || '').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : -1;
};
function sortFunds(list) {
  return list.slice().sort((a, b) =>
    returnRank(b) - returnRank(a)
    || riskRank(a.riskLevel) - riskRank(b.riskLevel)
    || convertToHKD(a.minInvestment || 0, a.currency?.[0] || 'HKD')
      - convertToHKD(b.minInvestment || 0, b.currency?.[0] || 'HKD'));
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

// 货架卡上的迷你净值曲线（2026-12-10 改版）：取序列末 26 个周频点（半年），
// 纯 SVG、无坐标轴、无刻度——这一格回答「走势像不像话」，精确口径与区间收益留给详情页。
// 点数即周数，图注按实际点数生成，不写死「26 週」。
const SPARK_POINTS = 26;
function sparkOf(series) {
  const src = Array.isArray(series) ? series.slice(-SPARK_POINTS) : [];
  if (src.length < 2) return null;
  const min = Math.min(...src);
  const max = Math.max(...src);
  const span = max - min || 1;
  const pts = src.map((v, i) => {
    const x = (i / (src.length - 1)) * 240;
    const y = 33 - ((v - min) / span) * 30; // 3 ~ 33，上下各留 3px
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return { line: pts.join(' '), area: `0,36 ${pts.join(' ')} 240,36`, weeks: src.length };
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

export default function Funds({ tab: tabProp, navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const [sheetOpen, setSheetOpen] = useState(false);

  // 游客兜底（2026-12-10）：基金段只对登录用户开放；即便深链进来也不读 u1 的持仓。
  const p = isLoggedIn
    ? getFundPortfolio()
    : { rows: [], marketValueHKD: 0, costHKD: 0, pnlHKD: 0, latestNavDate: null, pendingRedeemHKD: 0 };
  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  const products = piOk ? funds.filter(f => f.status === 'open') : [];
  const productList = sortFunds(products);
  const heldFundIds = new Set(p.rows.map(r => r.fundId));

  const orders = isLoggedIn ? myFundOrders() : [];
  const pendingOrders = orders.filter(o => o.status === FUND_ORDER_STATUS.PENDING);
  const pendingSubscribeHKD = pendingOrders
    .filter(o => o.type === 'subscribe')
    .reduce((sum, o) => sum + convertToHKD(Number(o.amount) || 0, o.currency || 'HKD'), 0);
  const pendingRedeemHKD = p.pendingRedeemHKD || 0;
  const statements = isLoggedIn ? myFundStatements() : [];

  // 两个视图（2026-12-10 标注）：
  //   #funds / #funds/products → 探索段的**货架**：只有可认购产品，没有资产卡、没有持仓签；
  //   #funds/holdings          → 账户视图：基金资产 + 交易与对账 + 持有基金。
  // 原来那对「持仓 / 产品」页签撤掉：它让「探索 = 能投的」这一段里同时出现「已投的」资产卡，
  // 与三段分工（探索能投的 / 财富已投的 / 资金剩下的钱）相矛盾。
  // 非 PI / 过期 PI（2026-12-06）：货架只给服务说明与认证入口，持仓服务面照常。
  const accountView = tabProp === 'holdings';

  const pnlPct = p.costHKD > 0 ? (p.pnlHKD / p.costHKD) * 100 : 0;
  const pnlDown = p.pnlHKD < 0;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <DiscoverHeader
          navigate={navigate}
          current="funds"
          count={accountView ? (p.rows.length || null) : (piOk ? funds.length : null)}
          countLabel={accountView ? t('只基金') : t('只产品')}
          isLoggedIn={isLoggedIn}
        />

        <div className="hb-body">
          {accountView ? (
            <>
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

              {p.rows.length > 0 ? (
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
                  <HbButton variant="outline" onClick={() => navigate('#funds/products')}>
                    {t('去看产品')}
                  </HbButton>
                </HbEmpty>
              )}
            </>
          ) : (
            <div className="hb-fund-products">
              {!piOk ? (
                <div className="hb-fund-pi">
                  <HbNote>{t('需完成专业投资者（PI）认证后方可查看并申购基金产品')}</HbNote>
                  <HbButton variant="outline" onClick={() => navigate('#pi-services')}>{t('了解专业投资者服务')}</HbButton>
                </div>
              ) : (
                <>
                  <section className="hb-fund-group">
                      <h2 className="hb-h2 hb-sec-h">{t('产品')}<em>{productList.length}</em></h2>
                      {productList.map(f => {
                        const spark = sparkOf(f.navSeries);
                        return (
                          <button
                            key={f.id}
                            className="hb-fcard"
                            onClick={() => navigate(`#fund/${f.id}`)}
                            aria-label={`${t(f.name)} · ${t('查看详情')}`}
                          >
                            <span className="hb-fcard-head">
                              <span className="hb-fcard-type">{t(f.type)}</span>
                              {heldFundIds.has(f.id) && <span className="hb-fcard-held">{t('已持有')}</span>}
                              <ChevronRight size={15} aria-hidden="true" />
                            </span>
                            <span className="hb-fcard-name">{t(f.name)}</span>
                            <span className="hb-fcard-return">
                              <b>{prettyReturn(t(f.returnValue))}</b>
                              <span className={f.riskLevel === HIGH_RISK ? 'hb-fcard-risk is-high' : 'hb-fcard-risk'}>
                                {t(f.riskLevel)}
                              </span>
                            </span>
                            <span className="hb-fcard-sub">{t(f.returnLabel)} · {t(f.returnNote)}</span>
                            {spark ? (
                              <span className="hb-fcard-spark">
                                <span className="hb-fcard-spark-cap">
                                  {t('净值走势')} · {spark.weeks} {t('周')}
                                </span>
                                <svg viewBox="0 0 240 36" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                                  <polyline className="hb-fcard-spark-area" points={spark.area} />
                                  <polyline className="hb-fcard-spark-line" points={spark.line} />
                                </svg>
                              </span>
                            ) : null}
                            <span className="hb-fcard-facts">
                              <span>
                                <i>{t('锁定期')}</i>
                                <b>{fundMonthsLabel(f.lockMonths, t, t('无锁定'))}</b>
                              </span>
                              <span>
                                <i>{t('起投')}</i>
                                <b>{formatMinInvestment(f.minInvestment, lang, t('万'), f.navMeta?.currency || 'HKD')}</b>
                              </span>
                              <span>
                                <i>{t('赎回')}</i>
                                <b>T+{f.redemptionDays}</b>
                              </span>
                            </span>
                          </button>
                        );
                      })}
                  </section>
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
