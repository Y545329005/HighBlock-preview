import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import {
  cancelProjectOrder, cancelFundOrder,
  getProjectOrders, getLiveProjectById, projectTitle,
  myFundOrders, FUND_ORDER_STATUS,
  formatMoney, formatExactAmount, formatShares, CURRENCY_META,
  getManagerForUser, currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbSheet, HbButton, HbTabs, HbChips } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';
// 交易进度（2026-12-15 统一页；原「缴款计划」→「认购进度」→「交易进度」）
//
// 一个账户级进度页，基金在前、项目在后（基金优先）：
//   · 基金签（默认）：基金申购/赎回订单（all/pending/confirmed 筛选），待确认可撤销；
//   · 项目签：项目认购订单（待确权/已确权/已结束），待确权可撤销；
// 两域待确认卡共用同一套 .hb-plan-card 与 44px 胶囊双键，撤销共用同一个 HbSheet 确认层。
// 原 #fund-orders 的完整基金台账并入本页基金签，旧路由重定向到 #payment-plan/funds。
// 路由参数：
//   #payment-plan                         → 基金签（默认）
//   #payment-plan/funds[/pending]         → 基金签（可带待确认筛选）
//   #payment-plan/projects[ /<orderId> ]   → 项目签（可定位高亮订单）
//   #payment-plan/<orderId>               → 旧深链兼容：项目签 + 定位
const SYM = { USD: 'US$', CNY: 'CN¥', HKD: 'HK$' };
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const money = (currency, value) => {
  const symbol = CURRENCY_META[String(currency || '').toUpperCase()]?.symbol || '';
  return `${symbol} ${formatExactAmount(value, currency)}`;
};
const FUND_STATUS_META = {
  [FUND_ORDER_STATUS.PENDING]: { key: '待确认', tone: 'pending' },
  [FUND_ORDER_STATUS.CONFIRMED]: { key: '已成交', tone: 'done' },
  [FUND_ORDER_STATUS.REJECTED]: { key: '已驳回', tone: 'plain' },
  [FUND_ORDER_STATUS.CANCELLED]: { key: '已撤销', tone: 'plain' },
};
const FUND_FILTERS = [
  { key: 'all', label: '全部' },
  { key: FUND_ORDER_STATUS.PENDING, label: '待确认' },
  { key: FUND_ORDER_STATUS.CONFIRMED, label: '已成交' },
];
// 基金订单时间：今天 / 昨天 / 今年内 M月D日 / 跨年带年份，结尾到分（原 FundOrders 同款）。
function formatWhen(stamp, lang, t) {
  const matched = String(stamp || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (!matched) return stamp || '—';
  const [, year, month, day, hour, minute] = matched;
  const pad = n => String(n).padStart(2, '0');
  const now = new Date();
  const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const before = new Date(now.getTime() - 86400000);
  const yesterdayKey = `${before.getFullYear()}-${pad(before.getMonth() + 1)}-${pad(before.getDate())}`;
  const dateKey = `${year}-${month}-${day}`;
  const time = `${hour}:${minute}`;
  if (dateKey === todayKey) return `${t('今天')} ${time}`;
  if (dateKey === yesterdayKey) return `${t('昨天')} ${time}`;
  if (lang === 'en') {
    const monthName = EN_MONTHS[Number(month) - 1];
    return Number(year) === now.getFullYear()
      ? `${Number(day)} ${monthName}, ${time}`
      : `${Number(day)} ${monthName} ${year}, ${time}`;
  }
  const yearPart = Number(year) === now.getFullYear() ? '' : `${year}年`;
  return `${yearPart}${Number(month)}月${Number(day)}日 ${time}`;
}
const isTabKey = (p) => p === 'funds' || p === 'projects';

export default function PaymentPlan({ navigate, replaceNavigate, goBack, setToast, routeParam, subParam }) {
  const { t, lang } = useLang();
  const initialTab = routeParam === 'funds'
    ? 'funds'
    : routeParam === 'projects'
      ? 'projects'
      : routeParam
        ? 'projects'   // 旧深链 #payment-plan/<orderId>
        : 'funds';     // 默认基金签（基金优先）
  const initialFocusId = initialTab === 'projects'
    ? (routeParam === 'projects' ? (subParam || null) : (isTabKey(routeParam) ? null : (routeParam || null)))
    : null;
  const initialFundFilter = initialTab === 'funds'
    ? (subParam === 'pending'
      ? FUND_ORDER_STATUS.PENDING
      : (subParam === FUND_ORDER_STATUS.CONFIRMED ? FUND_ORDER_STATUS.CONFIRMED : 'all'))
    : 'all';
  const [tab, setTab] = useState(initialTab);
  const [fundFilter, setFundFilter] = useState(initialFundFilter);
  const [cancelTarget, setCancelTarget] = useState(null);
  const focusRef = useRef(null);
  const focusId = initialFocusId;
  useEffect(() => {
    if (!focusId) return;
    const el = focusRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [focusId]);

  // ── 项目认购 ──────────────────────────────────────────────
  const orders = getProjectOrders()
    .slice()
    .sort((a, b) => String(b.signedAt).localeCompare(String(a.signedAt)));
  const pending = orders.filter((o) => o.status === 'pending_confirm');
  const done = orders.filter((o) => o.status === 'confirmed');
  const closed = orders.filter((o) => o.status === 'refunded' || o.status === 'cancelled');
  const manager = getManagerForUser(currentUser.id);
  const pendingByCcy = pending.reduce((acc, o) => {
    acc[o.currency] = (acc[o.currency] || 0) + Number(o.amount || 0);
    return acc;
  }, {});
  const hasPending = pending.length > 0;

  // ── 基金订单 ──────────────────────────────────────────────
  const allFundOrders = myFundOrders();
  const fundPending = allFundOrders.filter((o) => o.status === FUND_ORDER_STATUS.PENDING);
  const visibleFundOrders = fundFilter === 'all'
    ? allFundOrders
    : allFundOrders.filter((o) => o.status === fundFilter);
  const fundFilterItems = FUND_FILTERS.map((f) => ({
    key: f.key,
    label: f.key === FUND_ORDER_STATUS.PENDING && fundPending.length > 0
      ? `${t(f.label)} ${fundPending.length}`
      : t(f.label),
  }));

  // ── 页签 / 筛选切换（同步 hash，用 replace 不压栈）────────────
  const changeTab = (key) => {
    setTab(key);
    if (replaceNavigate) replaceNavigate(key === 'funds' ? '#payment-plan/funds' : '#payment-plan/projects');
  };
  const changeFundFilter = (key) => {
    setFundFilter(key);
    if (replaceNavigate) {
      const suffix = key === FUND_ORDER_STATUS.PENDING
        ? '/pending'
        : key === FUND_ORDER_STATUS.CONFIRMED ? '/confirmed' : '';
      replaceNavigate(`#payment-plan/funds${suffix}`);
    }
  };

  // ── 撤销（项目认购 / 基金申赎共用确认层）────────────────────
  const doCancel = () => {
    if (!cancelTarget) return;
    const { kind, order } = cancelTarget;
    const res = kind === 'project' ? cancelProjectOrder(order.id) : cancelFundOrder(order.id);
    if (!res.ok) { setToast?.(res.error); return; }
    setCancelTarget(null);
    setToast?.(t(kind === 'project' ? '已撤销认购' : '申请已撤销'));
  };
  const nameOf = (o) => {
    const p = getLiveProjectById(o.projectId);
    return p ? projectTitle(p, lang) : o.projectId;
  };
  const statusLabel = (o) => {
    if (o.status === 'pending_confirm') return t('待确权');
    if (o.status === 'confirmed') return t('已确权');
    if (o.status === 'refunded') return t('已退款');
    return t('已撤销');
  };
  const subLine = (o) => {
    if (o.status === 'pending_confirm') return `${o.id} · ${t('待定价确权')}`;
    return `${o.id} · ${String(o.confirmedAt || o.refundedAt || o.cancelledAt || '').slice(0, 10)}`;
  };

  const renderOrder = (o) => {
    const isPending = o.status === 'pending_confirm';
    const tone = isPending ? 'pending' : o.status === 'confirmed' ? 'done' : 'plain';
    return (
      <div
        key={o.id}
        ref={focusId === o.id ? focusRef : undefined}
        className={`hb-plan-card${focusId === o.id ? ' is-focus' : ''}`}
      >
        <div className="hb-plan-card-top">
          <span className="hb-plan-name">{nameOf(o)}</span>
          <span className="hb-plan-amount">
            {SYM[o.currency] || 'HK$'} {formatMoney(o.amount)}
          </span>
        </div>
        <div className="hb-plan-card-meta">
          <span className="hb-plan-sub">{subLine(o)}</span>
          <span className={`hb-plan-status hb-plan-status--${tone}`}>{statusLabel(o)}</span>
        </div>
        <div className={`hb-plan-actions${isPending ? '' : ' is-one'}`}>
          <button
            type="button"
            className="hb-plan-btn"
            onClick={() => navigate(`#subscription-doc/${o.id}`)}
          >
            {t('查看单据')}
          </button>
          {isPending ? (
            <button
              type="button"
              className="hb-plan-btn hb-plan-btn--danger"
              onClick={() => setCancelTarget({ kind: 'project', order: o })}
            >
              {t('撤销认购')}
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  const renderFundOrder = (o) => {
    const meta = FUND_STATUS_META[o.status] || FUND_STATUS_META[FUND_ORDER_STATUS.PENDING];
    const isRedeem = o.type === 'redeem';
    const isPending = o.status === FUND_ORDER_STATUS.PENDING;
    const isDone = o.status === FUND_ORDER_STATUS.CONFIRMED;
    const main = isRedeem
      ? (isDone
        ? { k: t('回款金额'), v: money(o.currency, o.netAmount ?? o.amount ?? 0) }
        : { k: t('赎回份额'), v: `${formatShares(o.shares)} ${t('份')}` })
      : (isDone
        ? { k: t('确认份额'), v: `${formatShares(o.shares)} ${t('份')}` }
        : { k: t('申购金额'), v: money(o.currency, o.amount || 0) });
    const rows = [];
    if (isDone && !isRedeem) {
      rows.push({ k: t('申购金额'), v: money(o.currency, o.amount || 0) });
      if ((o.feeAmount || 0) > 0) rows.push({ k: t('认购费'), v: money(o.currency, o.feeAmount) });
      rows.push({ k: t('确认净值'), v: `${o.nav}（${o.navDate}）` });
    }
    if (isDone && isRedeem) {
      rows.push({ k: t('赎回份额'), v: `${formatShares(o.shares)} ${t('份')}` });
      rows.push({ k: t('赎回费'), v: money(o.currency, o.feeAmount || 0) });
      rows.push({ k: t('确认净值'), v: `${o.nav}（${o.navDate}）` });
    }
    if (isPending && isRedeem && o.amount != null) {
      rows.push({ k: t('预估回款'), v: money(o.currency, o.amount) });
    }
    return (
      <div key={o.id} className="hb-plan-card">
        <div className="hb-plan-card-top">
          <span className="hb-plan-name">
            {t(o.fundName)} <span className="hb-plan-type">{t(isRedeem ? '赎回' : '申购')}</span>
          </span>
          <span className="hb-plan-amount">{main.v}</span>
        </div>
        <div className="hb-plan-card-meta">
          <span className="hb-plan-sub">{main.k} · {o.id} · {formatWhen(o.createdAt, lang, t)}</span>
          <span className={`hb-plan-status hb-plan-status--${meta.tone}`}>{t(meta.key)}</span>
        </div>
        {rows.length > 0 ? (
          <div className="hb-plan-frows">
            {rows.map((row) => (
              <div className="hb-plan-frow" key={row.k}>
                <span>{row.k}</span>
                <b>{row.v}</b>
              </div>
            ))}
          </div>
        ) : null}
        {isPending ? (
          <p className="hb-plan-fnote">
            {t(isRedeem ? '份额已冻结，财务确认后回款至可用余额' : '资金已冻结，财务确认后成交')}
          </p>
        ) : null}
        {o.status === FUND_ORDER_STATUS.CANCELLED ? (
          <p className="hb-plan-fnote">
            {formatWhen(o.updatedAt, lang, t)} · {t(isRedeem ? '份额已解冻，未成交' : '资金已解冻，未成交')}
          </p>
        ) : null}
        {o.status === FUND_ORDER_STATUS.REJECTED ? (
          <p className="hb-plan-fnote is-danger">
            {t('驳回原因')}：{o.rejectReason ? t(o.rejectReason) : '—'}
          </p>
        ) : null}
        <div className={`hb-plan-actions${isPending ? '' : ' is-one'}`}>
          <button
            type="button"
            className="hb-plan-btn"
            onClick={() => navigate(`#fund/${o.fundId}`)}
          >
            {t('查看基金')}
          </button>
          {isPending ? (
            <button
              type="button"
              className="hb-plan-btn hb-plan-btn--danger"
              onClick={() => setCancelTarget({ kind: 'fund', order: o })}
            >
              {t('撤销申请')}
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  const sheetKind = cancelTarget?.kind;
  const sheetOrder = cancelTarget?.order;
  const sheetIsRedeem = sheetOrder?.type === 'redeem';

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 4px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('交易进度')}
              </h1>
            </div>
          </div>
          <HbTabs
            fill
            ariaLabel={t('交易进度')}
            value={tab}
            onChange={changeTab}
            items={[
              { key: 'funds', label: t('基金列表') },
              { key: 'projects', label: t('项目列表') },
            ]}
          />
        </div>
        <div className="hb-body">
          {tab === 'funds' ? (
            <>
              <div className="hb-plan-filters">
                <HbChips
                  items={fundFilterItems}
                  value={fundFilter}
                  onChange={changeFundFilter}
                  ariaLabel={t('交易进度')}
                />
              </div>
              {visibleFundOrders.length === 0 ? (
                <div className="hb-plan-empty">{t('暂无交易记录')}</div>
              ) : (
                visibleFundOrders.map((o) => renderFundOrder(o))
              )}
            </>
          ) : (
            <>
              <div className="hb-svc-sum">
                <div className="hb-svc-sum-k">{t('待确权金额')}</div>
                <div className="hb-svc-sum-v">
                  {hasPending
                    ? Object.entries(pendingByCcy).map(([c, v]) => (
                      <span key={c} style={{ display: 'block' }}>
                        {SYM[c] || 'HK$'} {formatMoney(v)}
                      </span>
                    ))
                    : '—'}
                </div>
                <div className="hb-svc-sum-s">
                  {hasPending ? `${pending.length} ${t('笔待确权')}` : t('所有认购均已处理')}
                </div>
              </div>
              {hasPending ? (
                <div className="hb-sec">
                  <div className="hb-sec-h">
                    {t('待确权')}
                    <small>{pending.length} {t('项')}</small>
                  </div>
                  {pending.map((o) => renderOrder(o))}
                </div>
              ) : null}
              {done.length > 0 ? (
                <div className="hb-sec">
                  <div className="hb-sec-h">
                    {t('已确权')}
                    <small>{done.length} {t('项')}</small>
                  </div>
                  {done.map((o) => renderOrder(o))}
                </div>
              ) : null}
              {closed.length > 0 ? (
                <div className="hb-sec">
                  <div className="hb-sec-h">
                    {t('已结束')}
                    <small>{closed.length} {t('项')}</small>
                  </div>
                  {closed.map((o) => renderOrder(o))}
                </div>
              ) : null}
              {hasPending ? (
                <p className="hb-note" style={{ marginTop: 'var(--hb-s4)' }}>
                  {t('资金已冻结，确权时自动扣款；无需另行缴款。')}
                </p>
              ) : null}
              <div className="hb-svc-adv">
                <div className="hb-svc-adv-main">
                  <div className="hb-svc-adv-k">{t('需要调整认购安排？')}</div>
                  <div className="hb-svc-adv-n">
                    {manager ? `${manager.name} · ${t(manager.role || '专属客户经理')}` : t('专属客户经理')}
                  </div>
                </div>
                <button type="button" className="hb-svc-adv-go" onClick={() => navigate('#advisor')}>
                  {t('联系顾问')} ›
                </button>
              </div>
            </>
          )}
        </div>
      </div>
      {/* 撤销确认层：项目认购 / 基金申赎共用同一套（HbSheet + .hb-danger-note + 危险键） */}
      <HbSheet
        open={!!cancelTarget}
        title={t(sheetKind === 'fund' ? '撤销申请' : '撤销认购')}
        onClose={() => setCancelTarget(null)}
      >
        {cancelTarget ? (
          sheetKind === 'fund' ? (
            <>
              <div className="hb-kv">
                <span>{t('基金')}</span>
                <b>{t(sheetOrder.fundName)}</b>
              </div>
              <div className="hb-kv">
                <span>{t(sheetIsRedeem ? '赎回份额' : '申购金额')}</span>
                <b>
                  {sheetIsRedeem
                    ? `${formatShares(sheetOrder.shares)} ${t('份')}`
                    : money(sheetOrder.currency, sheetOrder.amount || 0)}
                </b>
              </div>
              <div className="hb-danger-note">
                <AlertTriangle size={18} aria-hidden="true" />
                <p>
                  {t(sheetIsRedeem
                    ? '撤销后，已冻结的赎回份额将即时释放回持仓。'
                    : '撤销后，已冻结的申购金额将即时释放回可用余额。')}
                </p>
              </div>
              <div className="hb-btnrow">
                <HbButton variant="outline" block onClick={() => setCancelTarget(null)}>{t('取消')}</HbButton>
                <HbButton variant="danger" block onClick={doCancel}>{t('确认撤销')}</HbButton>
              </div>
            </>
          ) : (
            <>
              <div className="hb-kv">
                <span>{t('认购项目')}</span>
                <b>{nameOf(sheetOrder)}</b>
              </div>
              <div className="hb-kv">
                <span>{t('认购金额')}</span>
                <b>{SYM[sheetOrder.currency] || 'HK$'} {formatMoney(sheetOrder.amount)}</b>
              </div>
              <div className="hb-danger-note">
                <AlertTriangle size={18} aria-hidden="true" />
                <p>{t('撤销后，已冻结的认购金额将即时释放回可用余额。')}</p>
              </div>
              <div className="hb-btnrow">
                <HbButton variant="outline" block onClick={() => setCancelTarget(null)}>{t('取消')}</HbButton>
                <HbButton variant="danger" block onClick={doCancel}>{t('确认撤销')}</HbButton>
              </div>
            </>
          )
        ) : null}
      </HbSheet>
    </div>
  );
}
