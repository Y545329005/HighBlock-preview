import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import {
  cancelProjectOrder,
  getProjectOrders, getLiveProjectById, projectTitle,
  formatMoney, getManagerForUser, currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbSheet, HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 认购进度（2026-12-06 三轮；原「缴款计划」）
//
// 线上认购是「下单即冻结、确权自动扣款」：没有用户另行缴款这一步，
// 所以这一页不再排「签约 + 30 天」的缴款日，只回答「钱冻了没有、到哪一步」。
// 由 projectOrders 派生，不新增事实。
//
// 入口：财富页项目段的待确权行（2026-12-14 起一律进本页，不再按笔数分流）；
// 行内再进回执，按 goBack 回本页。
// 待确权/已确权/已结束三段共用同一张订单卡（2026-12-15 效果稿方案 A）：
// 信息在上、底部两枚等宽胶囊键（查看单据 / 撤销认购）。撤销是资金动作，必过确认层；
// 确认后调 cancelProjectOrder，冻结金额即时释放回可用余额。
// 从项目详情「管理认购」进来时带 focusId（#payment-plan/<orderId>）定位该笔订单。
const SYM = { USD: 'US$', CNY: 'CN¥', HKD: 'HK$' };

export default function PaymentPlan({ navigate, goBack, setToast, focusId }) {
  const { t, lang } = useLang();
  const [cancelTarget, setCancelTarget] = useState(null);
  const focusRef = useRef(null);
  useEffect(() => {
    if (!focusId) return;
    const el = focusRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [focusId]);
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

  // 撤销认购（2026-12-15）：数据校验优先——失败保留确认层并提示原因；成功关层，
  // 列表是渲染期重读 getProjectOrders()，关层引发的重渲染自动回退，无需手动 tick。
  const doCancel = () => {
    if (!cancelTarget) return;
    const res = cancelProjectOrder(cancelTarget.id);
    if (!res.ok) { setToast?.(res.error); return; }
    setCancelTarget(null);
    setToast?.(t('已撤销认购'));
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
              onClick={() => setCancelTarget(o)}
            >
              {t('撤销认购')}
            </button>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('认购进度')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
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
        </div>
      </div>

      {/* 撤销确认层（2026-12-15）：与删除账户同一套（HbSheet + .hb-danger-note + .hb-btnrow + 危险键） */}
      <HbSheet open={!!cancelTarget} title={t('撤销认购')} onClose={() => setCancelTarget(null)}>
        {cancelTarget ? (
          <>
            <div className="hb-kv">
              <span>{t('认购项目')}</span>
              <b>{nameOf(cancelTarget)}</b>
            </div>
            <div className="hb-kv">
              <span>{t('认购金额')}</span>
              <b>{SYM[cancelTarget.currency] || 'HK$'} {formatMoney(cancelTarget.amount)}</b>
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
        ) : null}
      </HbSheet>
    </div>
  );
}
