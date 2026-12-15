import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  getPiStatusForUser, PI_STATUS, currentUser,
  getFundPortfolio, myFundOrders, myFundStatements,
  formatExactAmount, formatMoney, formatShares, convertToHKD, FUND_ORDER_STATUS,
} from '../mock/data';
import { useLang } from '../i18n';
import {
  HbButton, HbEmpty, HbList, HbNote, HbPill, HbRow, HbSheet,
} from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

// 基金账户视图（`#funds/holdings`，2026-12-14）
//
// 探索的「基金」段只放货架（能投的）；已投的（基金资产 + 交易与对账 + 持有基金）在这里，
// 入口是财富页「基金持仓」段头的「持仓明细 ›」。
// 它不是探索四段之一，所以不再渲染四枚页签——顶栏只有返回与标题，底栏隐藏（App 侧排除）。
//
// 服务面不因 PI 过期被锁：过期 PI 仍能看持仓、对账单与赎回（产品页与申购才需要 PI）。
const sign = (v) => (v < 0 ? '−' : '+');
const formatNav = (v) => (Number.isFinite(Number(v)) ? Number(v).toFixed(4) : '—');

// 持仓状态只给一个最需要知道的结论：赎回中 > 可赎回 > 锁定期 > 持有中。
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

export default function Funds({ navigate, goBack, isLoggedIn = true }) {
  const { t } = useLang();
  const [sheetOpen, setSheetOpen] = useState(false);

  const p = isLoggedIn
    ? getFundPortfolio()
    : { rows: [], marketValueHKD: 0, costHKD: 0, pnlHKD: 0, latestNavDate: null, pendingRedeemHKD: 0 };
  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;

  const orders = isLoggedIn ? myFundOrders() : [];
  const pendingOrders = orders.filter((o) => o.status === FUND_ORDER_STATUS.PENDING);
  const pendingSubscribeOrders = pendingOrders.filter((o) => o.type === 'subscribe');
  const pendingRedeemOrders = pendingOrders.filter((o) => o.type === 'redeem');
  const pendingSubscribeHKD = pendingSubscribeOrders
    .reduce((sum, o) => sum + convertToHKD(Number(o.amount) || 0, o.currency || 'HKD'), 0);
  const pendingRedeemHKD = p.pendingRedeemHKD || 0;
  const statements = isLoggedIn ? myFundStatements() : [];

  const pnlPct = p.costHKD > 0 ? (p.pnlHKD / p.costHKD) * 100 : 0;
  const pnlDown = p.pnlHKD < 0;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
              <ArrowLeft size={20} />
            </button>
            <span className="hb-detailbar-title">{t('基金持仓')}</span>
          </div>
        </div>

        <div className="hb-body">
          <section className="hb-pfolio hb-fund-hero" aria-label={t('基金资产（HKD）')}>
            <div className="hb-pfolio-k">{t('基金资产（HKD）')}</div>
            <div className="hb-pfolio-v">{formatMoney(p.marketValueHKD, 'HKD')}</div>
            <div className={`hb-pfolio-pnl${pnlDown ? ' is-down' : ''}`}>
              <strong className={pnlDown ? 'hb-amount-neg' : 'hb-amount-pos'}>
                {sign(p.pnlHKD)}{formatMoney(Math.abs(p.pnlHKD), 'HKD')}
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
            {/* 2026-12-15：待确认/赎回中不是死数字，点进统一交易进度页的基金签待确认筛选 */}
            <button type="button" className="hb-fund-quick-cell" onClick={() => navigate('#payment-plan/funds/pending')}>
              <span className="hb-fund-quick-k">{t('买入待确认')}</span>
              <b className="hb-fund-quick-v">{formatExactAmount(pendingSubscribeHKD)}</b>
              {pendingSubscribeOrders.length > 0 ? (
                <span className="hb-fund-quick-go">{t('待确认')} {pendingSubscribeOrders.length} ›</span>
              ) : null}
            </button>
            <button type="button" className="hb-fund-quick-cell" onClick={() => navigate('#payment-plan/funds/pending')}>
              <span className="hb-fund-quick-k">{t('赎回中')}</span>
              <b className="hb-fund-quick-v">{formatExactAmount(pendingRedeemHKD)}</b>
              {pendingRedeemOrders.length > 0 ? (
                <span className="hb-fund-quick-go">{t('待确认')} {pendingRedeemOrders.length} ›</span>
              ) : null}
            </button>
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
            /* 非 PI / 过期且无持仓：不摆空持仓卡，直接给服务说明与认证入口。 */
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
              <HbButton variant="outline" onClick={() => navigate('#funds')}>
                {t('去看产品')}
              </HbButton>
            </HbEmpty>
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
            onClick={() => { setSheetOpen(false); navigate('#payment-plan/funds'); }}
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
