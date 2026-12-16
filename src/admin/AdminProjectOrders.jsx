import { useEffect, useState } from 'react';
import { X, Check, RotateCcw, Ban, PenLine } from 'lucide-react';
import {
  projectOrders,
  suitabilityReviews,
  getProjectById,
  formatExactAmount,
  confirmProjectOrder,
  refundProjectOrder,
  cancelProjectOrder,
  resolveSuitabilityReview,
  suitabilityReviewValidUntil,
} from '../mock/data';
import { projectOrderStatusOf } from '../lib/projectOrderStatus';
import { useDrawerFocus } from './useDrawerFocus';

// 项目认购订单（2026-12-05 · 项目线上认购的后台对手方）
//
// 两个签对应两张表：
//  · 认购订单：问卷是意向、订单是钱，状态与金额口径都不同，不能并进问卷记录；
//  · 适当性复核：RPQ 低于产品评级时转 RO 人工审核，通过后才允许认购（不冻结资金）。
// 复核单 id 以 SR 开头、订单以 PO 开头，抽屉按前缀分流，避免两套选中态打架。
// 订单状态映射统一读 lib/projectOrderStatus（与 APP 同源；2026-12-16 对齐）：
// signed / frozen / pending_confirm 都归「处理中」，不再本地另写一份漏掉上游状态；
// 后台动作仍只对 pending_confirm 执行。
const ORDER_TONE_CLS = {
  gold: 'admin-pending-badge',
  ok: 'admin-ok-badge',
  plain: 'admin-muted-badge',
};
const orderStatusMeta = (status, long = false) => {
  const meta = projectOrderStatusOf(status);
  return {
    label: long ? meta.detail : meta.label,
    cls: ORDER_TONE_CLS[meta.tone] || 'admin-muted-badge',
    group: meta.group,
  };
};
const REVIEW_STATUS = {
  pending: { label: '待审核', cls: 'admin-pending-badge' },
  approved: { label: '已通过', cls: 'admin-ok-badge' },
  rejected: { label: '已驳回', cls: 'admin-muted-badge' },
};
const sym = (c) => (c === 'USD' ? '$' : c === 'CNY' ? '¥' : 'HK$');
const byTime = (a, b) => String(b.signedAt || b.submittedAt).localeCompare(String(a.signedAt || a.submittedAt));

export default function AdminProjectOrders({ navigate, detailId, admin }) {
  const operator = admin?.name || '运营后台';
  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState('orders');
  const [filter, setFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [msg, setMsg] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const refresh = () => setTick((n) => n + 1);

  const isReview = !!detailId && String(detailId).startsWith('SR');
  const selected = detailId && !isReview ? projectOrders.find((o) => o.id === detailId) : null;
  const reviewSelected = isReview ? suitabilityReviews.find((r) => r.id === detailId) : null;
  const drawerOpen = !!(selected || reviewSelected);
  const goList = () => { if (navigate) navigate('#admin/project-orders'); };
  const drawerRef = useDrawerFocus(drawerOpen, goList);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [drawerOpen]);

  const q = keyword.trim().toLowerCase();
  const orderRows = projectOrders
    .filter((o) => {
      const group = projectOrderStatusOf(o.status).group;
      if (filter !== 'all' && group !== filter) return false;
      if (!q) return true;
      const title = getProjectById(o.projectId)?.title || '';
      return `${o.id} ${o.userName || ''} ${o.userId} ${title}`.toLowerCase().includes(q);
    })
    .slice()
    .sort(byTime);

  const reviewRows = suitabilityReviews
    .filter((r) => {
      if (filter === 'pending' && r.status !== 'pending') return false;
      if (filter === 'done' && r.status === 'pending') return false;
      if (!q) return true;
      const title = getProjectById(r.projectId)?.title || '';
      return `${r.id} ${r.userName || ''} ${title}`.toLowerCase().includes(q);
    })
    .slice()
    .sort(byTime);

  const pending = projectOrders.filter((o) => o.status === 'pending_confirm').length;
  const confirmed = projectOrders.filter((o) => o.status === 'confirmed').length;
  const pendingReviews = suitabilityReviews.filter((r) => r.status === 'pending').length;

  const act = (kind, id) => {
    const order = projectOrders.find((o) => o.id === id);
    const res = kind === 'confirm' ? confirmProjectOrder(id, operator)
      : kind === 'refund' ? refundProjectOrder(id, operator)
        : cancelProjectOrder(id, order?.userId || '', operator);
    if (!res.ok) { setMsg(res.error); return; }
    setMsg(kind === 'confirm' ? '已确权，份额已计入客户持仓' : kind === 'refund' ? '未获配，冻结金额已解冻' : '订单已撤销');
    refresh();
  };
  const reviewAct = (id, pass) => {
    // 驳回必须写原因：客户侧要显示「为什么没通过」并引导重新测评（2026-12-06）。
    if (!pass && !reviewNote.trim()) {
      setMsg('驳回需填写原因，客户会在认购页看到');
      return;
    }
    const res = resolveSuitabilityReview(id, pass, admin?.name || 'RO', reviewNote.trim(), operator);
    if (!res.ok) { setMsg(res.error); return; }
    setReviewNote('');
    setMsg(pass ? '复核已通过，客户可继续认购' : '复核已驳回');
    refresh();
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>项目认购</h1>
        <span className="text-muted admin-header-summary">
          共 {projectOrders.length} 笔 · 待确权 {pending} 笔 · 已确权 {confirmed} 笔
          {pendingReviews > 0 ? ` · 待审适当性 ${pendingReviews} 笔` : ''}
        </span>
      </div>

      <div className="admin-filter-row">
        <button className={`admin-filter-btn ${tab === 'orders' ? 'active' : ''}`} onClick={() => { setTab('orders'); setFilter('all'); }}>
          认购订单
        </button>
        <button className={`admin-filter-btn ${tab === 'reviews' ? 'active' : ''}`} onClick={() => { setTab('reviews'); setFilter('all'); }}>
          适当性复核{pendingReviews > 0 ? ` (${pendingReviews})` : ''}
        </button>
      </div>

      <div className="admin-filter-row">
        {(tab === 'orders'
          ? [['all', '全部'], ['active', '处理中'], ['done', '已确权'], ['closed', '已结束']]
          : [['all', '全部'], ['pending', '待审核'], ['done', '已结束']]
        ).map(([k, label]) => (
          <button
            key={k}
            className={`admin-filter-btn ${filter === k ? 'active' : ''}`}
            onClick={() => setFilter(k)}
          >
            {label}
          </button>
        ))}
        <input
          className="admin-search-input"
          placeholder="搜索编号 / 客户 / 项目"
          aria-label="搜索编号 / 客户 / 项目"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      {msg ? (
        <p className="text-muted admin-header-summary" style={{ marginBottom: 8 }}>{msg}</p>
      ) : null}

      {tab === 'orders' ? (
        <div className="admin-table admin-table--subs">
          <div className="admin-table-header">
            <span className="col-name">订单 / 项目</span>
            <span className="col-name">客户</span>
            <span className="col-amount">认购金额</span>
            <span className="col-pending">状态</span>
            <span className="col-date">签署时间</span>
            <span className="col-actions">操作</span>
          </div>
          {orderRows.map((o) => {
            const project = getProjectById(o.projectId);
            const st = orderStatusMeta(o.status);
            return (
              <div
                key={o.id}
                className="admin-table-row"
                role="button"
                tabIndex={0}
                onClick={() => navigate && navigate(`#admin/project-orders/${o.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate && navigate(`#admin/project-orders/${o.id}`); }
                }}
              >
                <span className="col-name">
                  <strong>{o.id}</strong>
                  <span className="text-muted text-sm">{project ? project.title : o.projectId}</span>
                </span>
                <span className="col-name">
                  <strong>{o.userName || o.userId}</strong>
                  <span className="text-muted text-sm">{o.userId}</span>
                </span>
                <span className="col-amount">{sym(o.currency)}{formatExactAmount(o.amount)}</span>
                <span className="col-pending"><span className={st.cls}>{st.label}</span></span>
                <span className="col-date">{o.signedAt}</span>
                <span className="col-actions">
                  {o.status === 'pending_confirm' ? (
                    <button
                      className="btn-icon"
                      title="确权生效"
                      onClick={(e) => { e.stopPropagation(); act('confirm', o.id); }}
                    >
                      <Check size={16} />
                    </button>
                  ) : (
                    <button
                      className="btn-icon"
                      title="查看详情"
                      onClick={(e) => { e.stopPropagation(); navigate && navigate(`#admin/project-orders/${o.id}`); }}
                    >
                      <PenLine size={16} />
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          {orderRows.length === 0 && (
            <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的认购订单</span></div>
          )}
        </div>
      ) : (
        <div className="admin-table admin-table--subs">
          <div className="admin-table-header">
            <span className="col-name">复核 / 项目</span>
            <span className="col-name">客户</span>
            <span className="col-amount">等级对比</span>
            <span className="col-pending">状态</span>
            <span className="col-date">提交时间</span>
            <span className="col-actions">操作</span>
          </div>
          {reviewRows.map((r) => {
            const project = getProjectById(r.projectId);
            const st = REVIEW_STATUS[r.status] || REVIEW_STATUS.pending;
            return (
              <div
                key={r.id}
                className="admin-table-row"
                role="button"
                tabIndex={0}
                onClick={() => navigate && navigate(`#admin/project-orders/${r.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate && navigate(`#admin/project-orders/${r.id}`); }
                }}
              >
                <span className="col-name">
                  <strong>{r.id}</strong>
                  <span className="text-muted text-sm">{project ? project.title : r.projectId}</span>
                </span>
                <span className="col-name">
                  <strong>{r.userName || r.userId}</strong>
                  <span className="text-muted text-sm">{r.userId}</span>
                </span>
                <span className="col-amount">{r.clientRisk} / {r.productRisk}</span>
                <span className="col-pending"><span className={st.cls}>{st.label}</span></span>
                <span className="col-date">{r.submittedAt}</span>
                <span className="col-actions">
                  {r.status === 'pending' ? (
                    <button
                      className="btn-icon"
                      title="查看并审核"
                      onClick={(e) => { e.stopPropagation(); navigate && navigate(`#admin/project-orders/${r.id}`); }}
                    >
                      <PenLine size={16} />
                    </button>
                  ) : (
                    <button
                      className="btn-icon"
                      title="查看详情"
                      onClick={(e) => { e.stopPropagation(); navigate && navigate(`#admin/project-orders/${r.id}`); }}
                    >
                      <PenLine size={16} />
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          {reviewRows.length === 0 && (
            <div className="admin-table-row"><span className="admin-table-empty">暂无适当性复核记录</span></div>
          )}
        </div>
      )}

      {drawerOpen && <div className="admin-drawer-mask" onClick={goList} />}

      {drawerOpen && selected ? (
        <div className="admin-drawer" ref={drawerRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`认购订单 ${selected.id}`}>
          <div className="admin-drawer-head">
            <h3 className="admin-drawer-title">认购订单 · {selected.id}</h3>
            <button className="btn-icon" onClick={goList} aria-label="关闭"><X size={18} /></button>
          </div>
          <div className="admin-drawer-body">
            {msg ? <p className="form-error" style={{ marginBottom: 12 }}>{msg}</p> : null}
            <div className="admin-kv">
              <span>状态</span><strong>{orderStatusMeta(selected.status, true).label}</strong>
              <span>客户</span><strong>{selected.userName || selected.userId}（{selected.userId}）</strong>
              <span>项目</span><strong>{getProjectById(selected.projectId)?.title || selected.projectId}</strong>
              <span>认购金额</span><strong>{sym(selected.currency)}{formatExactAmount(selected.amount)}</strong>
              <span>签署时间</span><strong>{selected.signedAt || '—'}</strong>
              <span>确权时间</span><strong>{selected.confirmedAt || '—'}</strong>
              <span>退款时间</span><strong>{selected.refundedAt || '—'}</strong>
              <span>协议版本</span><strong>{selected.agreementVersion}</strong>
            </div>

            <h4 className="admin-drawer-subtitle">签署留痕</h4>
            {selected.signature ? (
              <img className="admin-sig-img" src={selected.signature} alt="手写签名" />
            ) : (
              <p className="text-muted text-sm">种子订单无签名图（演示数据）</p>
            )}

            {selected.status === 'pending_confirm' ? (
              <div className="admin-drawer-actions">
                <button className="btn btn-secondary btn-sm" onClick={() => act('cancel', selected.id)}>
                  <Ban size={14} /> 撤销
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => act('refund', selected.id)}>
                  <RotateCcw size={14} /> 标记未获配
                </button>
                <button className="btn btn-primary btn-sm" onClick={() => act('confirm', selected.id)}>
                  <Check size={14} /> 确权生效
                </button>
              </div>
            ) : projectOrderStatusOf(selected.status).group === 'active' ? (
              <p className="text-muted text-sm">该订单为上游历史状态，仅展示；待确权后可执行确权 / 退款 / 撤销。</p>
            ) : (
              <p className="text-muted text-sm">该订单已结束，不可再操作。</p>
            )}
          </div>
        </div>
      ) : null}

      {drawerOpen && reviewSelected ? (
        <div className="admin-drawer" ref={drawerRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`适当性复核 ${reviewSelected.id}`}>
          <div className="admin-drawer-head">
            <h3 className="admin-drawer-title">适当性复核 · {reviewSelected.id}</h3>
            <button className="btn-icon" onClick={goList} aria-label="关闭"><X size={18} /></button>
          </div>
          <div className="admin-drawer-body">
            {msg ? <p className="form-error" style={{ marginBottom: 12 }}>{msg}</p> : null}
            <div className="admin-kv">
              <span>状态</span><strong>{(REVIEW_STATUS[reviewSelected.status] || REVIEW_STATUS.pending).label}</strong>
              <span>客户</span><strong>{reviewSelected.userName || reviewSelected.userId}（{reviewSelected.userId}）</strong>
              <span>项目</span><strong>{getProjectById(reviewSelected.projectId)?.title || reviewSelected.projectId}</strong>
              <span>拟认购</span><strong>{formatExactAmount(reviewSelected.amount)}</strong>
              <span>客户等级</span><strong>{reviewSelected.clientRisk}</strong>
              <span>产品等级</span><strong>{reviewSelected.productRisk}</strong>
              <span>客户确认</span>
              <strong>
                {reviewSelected.acknowledgedAt
                  ? `${reviewSelected.acknowledgedAt}（${reviewSelected.ackVersion || '—'}）`
                  : '未记录'}
              </strong>
              <span>提交时间</span><strong>{reviewSelected.submittedAt}</strong>
              <span>复核人</span><strong>{reviewSelected.reviewer || '—'}</strong>
              {reviewSelected.status === 'approved' ? (
                <>
                  <span>有效期至</span>
                  <strong>{suitabilityReviewValidUntil(reviewSelected) || '—'}</strong>
                </>
              ) : null}
            </div>

            <h4 className="admin-drawer-subtitle">申请理由</h4>
            <p className="text-muted text-sm" style={{ marginBottom: 20 }}>
              {reviewSelected.reason || '未填写'}
            </p>

            {reviewSelected.status === 'pending' ? (
              <>
                <label className="admin-field" style={{ display: 'block', marginBottom: 16 }}>
                  <span className="text-muted text-sm">复核备注（驳回必填，客户可见）</span>
                  <textarea
                    rows={3}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    style={{ width: '100%', marginTop: 6 }}
                    placeholder="例如：风险测评与产品评级不匹配，建议重新测评后再申请"
                  />
                </label>
                <div className="admin-drawer-actions">
                  <button className="btn btn-secondary btn-sm" onClick={() => reviewAct(reviewSelected.id, false)}>
                    <Ban size={14} /> 驳回
                  </button>
                  <button className="btn btn-primary btn-sm" onClick={() => reviewAct(reviewSelected.id, true)}>
                    <Check size={14} /> 通过
                  </button>
                </div>
              </>
            ) : (
              <p className="text-muted text-sm">
                该复核已结束，不可再操作。
                {reviewSelected.reviewNote ? ` 复核备注：${reviewSelected.reviewNote}` : ''}
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
