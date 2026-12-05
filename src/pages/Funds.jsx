import { useState } from 'react';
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
      tone: 'gold',
    };
  }
  return { label: t('持有中'), tone: 'plain' };
}

export default function Funds({ tab: tabProp, navigate, goBack }) {
  const { t, lang } = useLang();
  const [sheetOpen, setSheetOpen] = useState(false);
  const p = getFundPortfolio();
  const piOk = getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  const products = piOk ? funds.filter(f => f.status === 'open') : [];
  const heldFundIds = new Set(p.rows.map(r => r.fundId));

  const orders = myFundOrders();
  const pendingOrders = orders.filter(o => o.status === FUND_ORDER_STATUS.PENDING);
  const pendingSubscribeHKD = pendingOrders
    .filter(o => o.type === 'subscribe')
    .reduce((sum, o) => sum + convertToHKD(Number(o.amount) || 0, o.currency || 'HKD'), 0);
  const pendingRedeemHKD = p.pendingRedeemHKD || 0;
  const statements = myFundStatements();

  const defaultTab = p.rows.length > 0 ? 'holdings' : 'products';
  const tab = tabProp === 'holdings' || tabProp === 'products' ? tabProp : defaultTab;
  const tabItems = [
    { key: 'holdings', label: t('我的基金') },
    { key: 'products', label: t('产品') },
  ];
  const onTab = (key) => {
    if (key === tab) return;
    navigate(key === 'products' ? '#funds/products' : '#funds/holdings');
  };

  const pnlPct = p.costHKD > 0 ? (p.pnlHKD / p.costHKD) * 100 : 0;
  const pnlDown = p.pnlHKD < 0;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar">
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ margin: 0 }}>{t('基金')}</h1>
            </div>
            <span className="hb-pills"><HbPill tone="gold">{t('代销为主')}</HbPill></span>
          </div>
          <HbTabs items={tabItems} value={tab} onChange={onTab} ariaLabel={t('基金视图')} />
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

          {tab === 'holdings' ? (
            p.rows.length > 0 ? (
              <>
                <h2 className="hb-h2 hb-sec-h">{t('持有基金')}<em>{p.rows.length}</em></h2>
                <div className="hb-pholdlist">
                  {p.rows.map((row) => {
                    const st = statusOf(row, t);
                    const rowPct = row.costAmount > 0 ? (row.pnl / row.costAmount) * 100 : 0;
                    const open = () => navigate(`#fund/${row.fundId}`);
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
                          <span className={`hb-fund-src is-${row.source}`}>
                            {t(row.source === 'self' ? '自营' : '代销')}
                          </span>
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
            ) : (
              <HbEmpty
                title={t('暂无基金持仓')}
                hint={t('完成一笔申购并经财务确认后，份额会显示在这里')}
              >
                <HbButton variant="outline" onClick={() => navigate('#funds/products')}>
                  {t('去看产品')}
                </HbButton>
              </HbEmpty>
            )
          ) : (
            <div className="hb-fund-products">
              {!piOk ? (
                <div className="hb-fund-pi">
                  <HbNote>{t('需完成专业投资者（PI）认证后方可查看并申购基金产品')}</HbNote>
                  <HbButton variant="outline" onClick={() => navigate('#kyc-pi')}>{t('去认证')}</HbButton>
                </div>
              ) : (
                <>
                  {products.map(f => (
                    <button
                      key={f.id}
                      className="p-funds-card"
                      onClick={() => navigate(`#fund/${f.id}`)}
                      aria-label={`${t(f.name)} · ${t('查看详情')}`}
                    >
                      <span className="p-funds-card-head">
                        <span className="p-funds-card-name" title={t(f.name)}>{t(f.name)}</span>
                        <span className={`p-funds-card-source ${f.source}`}>
                          {t(f.source === 'self' ? '自营' : '代销')}
                        </span>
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
                          <span className="p-funds-card-fact-v">{fundMonthsLabel(f.lockMonths, t)}</span>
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
                  {products.length === 0 && <HbEmpty title={t('暂无基金')} />}
                </>
              )}
            </div>
          )}

          <p className="hb-fund-foot">
            {t('基金由基金管理人发行与管理，本平台仅提供代销服务。投资有风险，过往业绩不代表未来表现。')}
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
