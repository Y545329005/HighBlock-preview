import { useEffect, useMemo, useState } from 'react';
import { X, Search, XCircle, CheckCircle, FolderOpen } from 'lucide-react';
import {
  getMaterialRequests,
  updateMaterialRequest,
  MATERIAL_REQUEST_STATUS,
  materialRequestStatusMeta,
  getProjectById,
  getProjectMaterialAsset,
  getInvestorUsers,
} from '../mock/data';

/* ===== 资料申请（2026-12-06）=====
   项目详情的「申请查看」只写 materialRequests，此前没有接收端——用户永远停在「已申请」。
   本页是办理队列：标记已提供 / 拒绝（必填原因）。处理结果写站内通知，用户端不需要新增 UI。
   记录没有 id，用 userId + projectId + type 作复合键（与数据层一致）。 */

const TYPE_LABELS = {
  bp: '商业计划书 · BP',
  minutes: '会议纪要',
  finance: '财务资料',
};

const TONE_CLS = {
  pending: 'admin-status-pending',
  provided: 'admin-status-approved',
  rejected: 'admin-status-rejected',
};

const FILTERS = [
  { key: 'pending', label: '待处理' },
  { key: 'all', label: '全部' },
  { key: 'done', label: '已处理' },
];

export default function AdminMaterialRequests({ admin }) {
  const [filter, setFilter] = useState('pending');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [tick, setTick] = useState(0);

  const operator = admin?.name || '运营后台';
  const rowsAll = useMemo(() => getMaterialRequests(), [tick]);
  const names = useMemo(() => {
    const m = new Map();
    getInvestorUsers().forEach((u) => { if (u.userId) m.set(u.userId, u.name || u.userId); });
    return m;
  }, [tick]);

  const pendingCount = rowsAll.filter((r) => (r.status || 'pending') === 'pending').length;

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const kw = keyword.trim().toLowerCase();
  const rows = rowsAll
    .filter((r) => {
      const st = r.status || 'pending';
      if (filter === 'pending') return st === 'pending';
      if (filter === 'done') return st !== 'pending';
      return true;
    })
    .filter((r) => {
      if (!kw) return true;
      const project = getProjectById(r.projectId);
      return [names.get(r.userId), project?.title, TYPE_LABELS[r.type], r.note].some((v) => String(v || '').toLowerCase().includes(kw));
    });

  const open = (r) => { setSelected(r); setNote(r.handleNote || ''); setMsg(''); };
  const selectedAsset = selected ? getProjectMaterialAsset(selected.projectId, selected.type) : null;

  const apply = (status) => {
    const res = updateMaterialRequest(selected.userId, selected.projectId, selected.type, { status, handleNote: note.trim() }, { operator });
    if (res.ok === false) { setMsg(res.error || '操作失败'); return; }
    setMsg(status === MATERIAL_REQUEST_STATUS.PROVIDED ? '已标记为已提供，用户收到站内通知' : '已拒绝，用户收到站内通知');
    setTick((n) => n + 1);
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>资料申请</h1>
        <span className="text-muted admin-header-summary">
          共 {rowsAll.length} 条 · 待处理 {pendingCount}
        </span>
      </div>

      <div className="admin-filter-row">
        {FILTERS.map((f) => (
          <button key={f.key} className={`admin-filter-btn ${filter === f.key ? 'active' : ''}`} onClick={() => setFilter(f.key)}>
            {f.label}{f.key === 'pending' && pendingCount ? ` (${pendingCount})` : ''}
          </button>
        ))}
        <input
          className="admin-search-input"
          placeholder="搜索项目 / 客户 / 资料类型"
          aria-label="搜索项目 / 客户 / 资料类型"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      {msg ? <p className="text-muted admin-header-summary" style={{ marginBottom: 8 }}>{msg}</p> : null}

      <div className="admin-table admin-table--materials">
        <div className="admin-table-header">
          <span className="col-name">项目</span>
          <span className="col-name">客户</span>
          <span className="col-type">资料类型</span>
          <span className="col-note">申请备注</span>
          <span className="col-date">申请时间</span>
          <span className="col-status">状态</span>
          <span className="col-actions">操作</span>
        </div>
        {rows.map((r) => {
          const project = getProjectById(r.projectId);
          const st = r.status || 'pending';
          return (
            <div
              key={`${r.userId}|${r.projectId}|${r.type}`}
              className="admin-table-row"
              role="button"
              tabIndex={0}
              onClick={() => open(r)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(r); } }}
            >
              <span className="col-name">
                <strong>{project?.title || r.projectId}</strong>
                <span className="text-muted text-sm">{r.projectId}</span>
              </span>
              <span className="col-name">
                <strong>{names.get(r.userId) || r.userId}</strong>
                <span className="text-muted text-sm">{r.userId}</span>
              </span>
              <span className="col-type">{TYPE_LABELS[r.type] || r.type}</span>
              <span className="col-note">{r.note || '—'}</span>
              <span className="col-date">{r.at}</span>
              <span className="col-status">
                <span className={`status-badge ${TONE_CLS[st] || 'admin-status-closed'}`}>{materialRequestStatusMeta[st]?.label || st}</span>
              </span>
              <span className="col-actions">
                <button className="btn-icon" title={st === 'pending' ? '办理' : '查看'} aria-label={st === 'pending' ? '办理' : '查看'} onClick={(e) => { e.stopPropagation(); open(r); }}>
                  {st === 'pending' ? <FolderOpen size={15} /> : <Search size={15} />}
                </button>
              </span>
            </div>
          );
        })}
        {rows.length === 0 && (
          <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的资料申请</span></div>
        )}
      </div>

      {selected && (
        <div className="admin-drawer-mask" onClick={() => setSelected(null)}>
          <aside className="admin-drawer" role="dialog" aria-modal="true" aria-label="资料申请详情" onClick={(e) => e.stopPropagation()}>
            <div className="admin-drawer-head">
              <h3 className="admin-drawer-title">资料申请办理</h3>
              <button className="btn-icon" title="关闭" aria-label="关闭" onClick={() => setSelected(null)}><X size={16} /></button>
            </div>
            <div className="admin-drawer-body">
              <div className="detail-stat-row">
                <div className="detail-stat"><span className="detail-stat-label">项目</span><span className="detail-stat-value">{getProjectById(selected.projectId)?.title || selected.projectId}</span></div>
                <div className="detail-stat"><span className="detail-stat-label">客户</span><span className="detail-stat-value">{names.get(selected.userId) || selected.userId}</span></div>
              </div>
              <div className="detail-stat-row">
                <div className="detail-stat"><span className="detail-stat-label">资料类型</span><span className="detail-stat-value">{TYPE_LABELS[selected.type] || selected.type}</span></div>
                <div className="detail-stat"><span className="detail-stat-label">申请时间</span><span className="detail-stat-value">{selected.at}</span></div>
              </div>
              <p className="admin-form-hint">客户备注：{selected.note || '—'}</p>
              <p className="admin-form-hint">
                当前状态：{materialRequestStatusMeta[selected.status || 'pending']?.label}
                {selected.handledBy ? ` · ${selected.handledBy} 于 ${selected.handledAt} 处理` : ''}
              </p>
              {selected.handleNote ? <p className="admin-form-hint">办理备注：{selected.handleNote}</p> : null}
              {selectedAsset ? (
                <p className="admin-form-hint">
                  已投放文件：{selectedAsset.title}（{selectedAsset.pages} 页 · {selectedAsset.sizeMb} MB）。客户在 App 内查看，不提供下载。
                </p>
              ) : (
                <p className="admin-form-hint">
                  该项目尚未投放对应文件；请先到「受控文件」新增该项目的此类材料，否则标记「已提供」后客户只看到状态、没有查看入口。
                </p>
              )}

              <div className="form-group">
                <label className="form-label">办理备注（拒绝时必填）</label>
                <textarea
                  className="form-input"
                  rows={4}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="例如：已由客户经理发送摘要 / 该阶段不提供财务底稿"
                />
              </div>
              <p className="admin-form-hint">处理结果会向客户发送站内通知，并深链回项目详情。</p>
            </div>
            <div className="admin-drawer-actions">
              {(selected.status || 'pending') === 'pending' && (
                <>
                  <button className="btn btn-md btn-secondary" onClick={() => {
                    if (!note.trim()) { setMsg('拒绝时必须填写办理备注'); return; }
                    apply(MATERIAL_REQUEST_STATUS.REJECTED);
                  }}><XCircle size={15} /> 拒绝</button>
                  <button className="btn btn-md btn-primary" onClick={() => apply(MATERIAL_REQUEST_STATUS.PROVIDED)}>
                    <CheckCircle size={15} /> 标记已提供
                  </button>
                </>
              )}
              {(selected.status || 'pending') !== 'pending' && (
                <span className="text-muted text-sm">该申请已办理；如客户再次申请，会在同一复合键上更新。</span>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
