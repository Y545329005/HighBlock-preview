import { useEffect, useState } from 'react';
import { X, Check, RotateCcw, Ban, PenLine } from 'lucide-react';
import {
  projectOrders,
  getProjectById,
  formatExactAmount,
  confirmProjectOrder,
  refundProjectOrder,
  cancelProjectOrder,
} from '../mock/data';
import { useDrawerFocus } from './useDrawerFocus';

// 项目认购订单（2026-12-05 · 项目线上认购的后台对手方）
//
// 与「问卷记录」（AdminSubscriptions）分开：问卷是咨询意向，不涉及资金；
// 这张表是认购订单，有签名、有在途金额、有确权/退款两条终态。
// 两者混在一个列表会出现「状态对不上、金额对不上」的老问题。
const STATUS = {
  pending_confirm: { label: '待定价确权', cls: 'admin-pending-badge' },
  confirmed: { label: '已确权', cls: 'admin-ok-badge' },
  refunded: { label: '未获配 · 已退款', cls: 'admin-muted-badge' },
  cancelled: { label: '已撤销', cls: 'admin-muted-badge' },
};
const sym = (c) => (c === 'USD' ? '$' : c === 'CNY' ? '¥' : 'HK$');
const byTime = (a, b) => String(b.signedAt).localeCompare(String(a.signedAt));

export default function AdminProjectOrders({ navigate, detailId }) {
  const [tick, setTick] = useState(0);
  const [filter, setFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [msg, setMsg] = useState('');
  const refresh = () => setTick((n) => n + 1);
  const selected = detailId ? projectOrders.find((o) => o.id === detailId) : null;
  const drawerOpen = !!selected;
  const goList = () => { if (navigate) navigate('#admin/project-orders'); };
  const drawerRef = useDrawerFocus(drawerOpen, goList);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [drawerOpen]);

  const rows = projectOrders
    .filter((o) => {
      if (filter === 'pending' && o.status !== 'pending_confirm') return false;
      if (filter === 'done' && !['confirmed', 'refunded', 'cancelled'].includes(o.status)) return false;
      const q = keyword.trim().toLowerCase();
      if (!q) return true;
      const title = getProjectById(o.projectId)?.title || '';
      return `${o.id} ${o.userName || ''} ${o.userId} ${title}`.toLowerCase().includes(q);
    })
    .slice()
    .sort(byTime);

  const pending = projectOrders.filter((o) => o.status === 'pending_confirm').length;
  const confirmed = projectOrders.filter((o) => o.status === 'confirmed').length;
  const closed = projectOrders.filter((o) => ['refunded', 'cancelled'].includes(o.status)).length;

  const act = (kind, id) => {
    const res = kind === 'confirm' ? confirmProjectOrder(id)
      : kind === 'refund' ? refundProjectOrder(id)
        : cancelProjectOrder(id);
    if (!res.ok) { setMsg(res.error); return; }
    setMsg(kind === 'confirm' ? '已确权，份额已计入客户持仓' : kind === 'refund' ? '已标记未获配，额度已解冻' : '订单已撤销');
    refresh();
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>项目认购</h1>
        <span className="text-muted admin-header-summary">
          共 {projectOrders.length} 笔 · 待确权 {pending} 笔 · 已确权 {confirmed} 笔 · 已结束 {closed} 笔
        </span>
      </div>

      <div className="admin-filter-row">
        {[
          ['all', '全部'],
          ['pending', '待确权'],
          ['done', '已结束'],
        ].map(([k, label]) => (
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
          placeholder="搜索订单号 / 客户 / 项目"
          aria-label="搜索订单号 / 客户 / 项目"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      {msg ? (
        <p className="text-muted admin-header-summary" style={{ marginBottom: 8 }}>{msg}</p>
      ) : null}

      <div className="admin-table admin-table--subs">
        <div className="admin-table-header">
          <span className="col-name">订单 / 项目</span>
          <span className="col-name">客户</span>
          <span className="col-amount">认购金额</span>
          <span className="col-pending">状态</span>
          <span className="col-date">签署时间</span>
          <span className="col-actions">操作</span>
        </div>
        {rows.map((o) => {
          const project = getProjectById(o.projectId);
          const st = STATUS[o.status] || STATUS.pending_confirm;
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
        {rows.length === 0 && (
          <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的认购订单</span></div>
        )}
      </div>

      {drawerOpen && <div className="admin-drawer-mask" onClick={goList} />}
      {drawerOpen && selected ? (
        <div className="admin-drawer" ref={drawerRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`认购订单 ${selected.id}`}>
          <div className="admin-drawer-head">
            <h3 className="admin-drawer-title">认购订单 · {selected.id}</h3>
            <button className="btn-icon" onClick={goList} aria-label="关闭"><X size={18} /></button>
          </div>
          <div className="admin-drawer-body">
            <div className="admin-kv">
              <span>状态</span><strong>{(STATUS[selected.status] || STATUS.pending_confirm).label}</strong>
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
            ) : (
              <p className="text-muted text-sm">该订单已结束，不可再操作。</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
