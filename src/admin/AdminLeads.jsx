import { useEffect, useMemo, useState } from 'react';
import { X, Search, Phone, MessageCircle, Copy, CheckCircle, XCircle } from 'lucide-react';
import {
  getConsultLeads,
  updateConsultLead,
  CONSULT_LEAD_STATUS,
  consultLeadStatusMeta,
  CONSULT_CHANNEL_LABELS,
  CONSULT_LEAD_SOURCES,
  CONSULT_LEAD_SOURCE_LABELS,
  leadSourceOf,
  accountManagers,
} from '../mock/data';

/* ===== 咨询线索后台（2026-12-06）=====
   前台的「立即咨询 / 咨询此项目」此前只写 consultLeads，全站没有读取方——提交即黑洞。
   本页是接待端：分配客户经理 → 标注已联系 → 转客户 / 关闭，备注写回同一条线索。
   状态机在数据层（updateConsultLead）校验，页面不放任改——状态是承诺，不是标签。 */

const TONE_CLS = {
  new: 'admin-status-pending',
  contacted: 'admin-status-upcoming',
  converted: 'admin-status-approved',
  closed: 'admin-status-closed',
};

const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'new', label: '待跟进' },
  { key: 'contacted', label: '已联系' },
  { key: 'converted', label: '已转客户' },
  { key: 'closed', label: '已关闭' },
];

function statusBadge(status) {
  const meta = consultLeadStatusMeta[status] || consultLeadStatusMeta.new;
  return <span className={`status-badge ${TONE_CLS[status] || 'admin-status-closed'}`}>{meta.label}</span>;
}

function contactText(lead) {
  if (!lead) return '';
  const tel = lead.channel === 'phone' || lead.channel === 'whatsapp';
  return tel ? `${lead.dialCode || '+852'} ${lead.contact}` : lead.contact;
}

// 来源标签（2026-12-14）：项目咨询 / 立即咨询 / RWA 服务。老快照缺少 source 时由 leadSourceOf 推导。
function sourceLabel(lead) {
  return CONSULT_LEAD_SOURCE_LABELS[leadSourceOf(lead)] || '立即咨询';
}

export default function AdminLeads({ admin }) {
  const [filter, setFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState(null);
  const [note, setNote] = useState('');
  const [managerId, setManagerId] = useState('');
  const [msg, setMsg] = useState('');
  const [tick, setTick] = useState(0);

  const operator = admin?.name || '运营后台';
  const leads = useMemo(() => getConsultLeads(), [tick]);
  const counts = useMemo(() => {
    const base = { new: 0, contacted: 0, converted: 0, closed: 0 };
    leads.forEach((l) => { base[l.status] = (base[l.status] || 0) + 1; });
    return base;
  }, [leads]);

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const kw = keyword.trim().toLowerCase();
  const rows = leads
    .filter((l) => (filter === 'all' ? true : l.status === filter))
    .filter((l) => (sourceFilter === 'all' ? true : leadSourceOf(l) === sourceFilter))
    .filter((l) => !kw || [
      l.name, l.contact, l.email, l.message, l.ref, l.projectTitle, l.note,
      sourceLabel(l), contactText(l),
    ].some((v) => String(v || '').toLowerCase().includes(kw)));

  const open = (lead) => {
    setSelected(lead);
    setNote(lead.note || '');
    setManagerId(lead.managerId || '');
    setMsg('');
  };

  const refresh = () => setTick((t) => t + 1);

  const apply = (patch, okText) => {
    const res = updateConsultLead(selected.id, patch, { operator });
    if (res.ok === false) { setMsg(res.error || '操作失败'); return; }
    setMsg(okText);
    refresh();
  };

  const saveAssignment = () => {
    apply({ managerId: managerId || null, note: note.trim() }, '归属与备注已保存');
  };

  const copyText = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setMsg(`${label}已复制`);
    } catch (e) {
      setMsg('复制失败，请手动选择');
    }
  };

  const copyContact = () => copyText(contactText(selected), '联系方式');

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>咨询线索</h1>
        <span className="text-muted admin-header-summary">
          共 {leads.length} 条 · 待跟进 {counts.new || 0} · 已联系 {counts.contacted || 0} · 已转客户 {counts.converted || 0}
        </span>
      </div>

      <div className="admin-filter-row">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            className={`admin-filter-btn ${filter === f.key ? 'active' : ''}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}{f.key === 'new' && counts.new ? ` (${counts.new})` : ''}
          </button>
        ))}
        <input
          className="admin-search-input"
          placeholder="搜索姓名 / 联系方式 / 电邮 / 项目 / 备注"
          aria-label="搜索姓名 / 联系方式 / 电邮 / 项目 / 备注"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      <div className="admin-filter-row">
        {[{ key: 'all', label: '全部来源' }, ...CONSULT_LEAD_SOURCES.map((s) => ({ key: s, label: CONSULT_LEAD_SOURCE_LABELS[s] }))].map((f) => (
          <button
            key={f.key}
            className={`admin-filter-btn ${sourceFilter === f.key ? 'active' : ''}`}
            onClick={() => setSourceFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {msg ? <p className="text-muted admin-header-summary" style={{ marginBottom: 8 }}>{msg}</p> : null}

      <div className="admin-table admin-table--leads">
        <div className="admin-table-header">
          <span className="col-name">线索</span>
          <span className="col-contact">联系方式</span>
          <span className="col-project">来源</span>
          <span className="col-date">提交时间</span>
          <span className="col-owner">归属客户经理</span>
          <span className="col-status">状态</span>
          <span className="col-actions">操作</span>
        </div>
        {rows.map((l) => {
          const manager = accountManagers.find((m) => m.id === l.managerId);
          return (
            <div
              key={l.id}
              className="admin-table-row"
              role="button"
              tabIndex={0}
              onClick={() => open(l)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(l); } }}
            >
              <span className="col-name">
                <strong>{l.name}</strong>
                <span className="text-muted text-sm">{CONSULT_CHANNEL_LABELS[l.channel] || l.channel}{l.userId ? ' · 已登录' : ' · 游客'}</span>
              </span>
              <span className="col-contact">{contactText(l)}</span>
              <span className="col-project">
                {sourceLabel(l)}
                {l.projectTitle ? <span className="text-muted text-sm"> · {l.projectTitle}</span> : null}
                {l.ref ? <span className="text-muted text-sm"> · {l.ref}</span> : null}
              </span>
              <span className="col-date">{l.submittedAt}</span>
              <span className="col-owner">{manager ? manager.name : <span className="text-muted">未分配</span>}</span>
              <span className="col-status">{statusBadge(l.status)}</span>
              <span className="col-actions">
                <button
                  className="btn-icon"
                  title={l.status === 'new' ? '跟进' : '查看'}
                  aria-label={l.status === 'new' ? '跟进' : '查看'}
                  onClick={(e) => { e.stopPropagation(); open(l); }}
                >
                  {l.status === 'new' ? <MessageCircle size={15} /> : <Search size={15} />}
                </button>
              </span>
            </div>
          );
        })}
        {rows.length === 0 && (
          <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的咨询线索</span></div>
        )}
      </div>

      {selected && (
        <div className="admin-drawer-mask" onClick={() => setSelected(null)}>
          <aside
            className="admin-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="咨询线索详情"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-drawer-head">
              <h3 className="admin-drawer-title">{selected.name}</h3>
              <button className="btn-icon" title="关闭" aria-label="关闭" onClick={() => setSelected(null)}><X size={16} /></button>
            </div>
            <div className="admin-drawer-body">
              {msg ? (
                <p className={msg.includes('需') || msg.includes('失败') ? 'form-error' : 'admin-form-hint'} style={{ marginBottom: 12 }}>{msg}</p>
              ) : null}
              <div className="detail-stat-row">
                <div className="detail-stat"><span className="detail-stat-label">状态</span><span className="detail-stat-value">{statusBadge(selected.status)}</span></div>
                <div className="detail-stat"><span className="detail-stat-label">渠道</span><span className="detail-stat-value">{CONSULT_CHANNEL_LABELS[selected.channel] || selected.channel}</span></div>
              </div>

              <div className="form-group">
                <label className="form-label">联系方式</label>
                <div className="admin-lead-contact">
                  <span>{contactText(selected)}</span>
                  <button className="btn-icon" title="复制联系方式" aria-label="复制联系方式" onClick={copyContact}><Copy size={15} /></button>
                </div>
              </div>

              <p className="admin-form-hint">
                来源：{sourceLabel(selected)}
                {selected.projectTitle ? ` · ${selected.projectTitle}` : ''}
                {selected.projectId ? `（${selected.projectId}）` : ''}
                {selected.ref ? ` · 查询编号 ${selected.ref}` : ''} · 提交 {selected.submittedAt}
                {selected.userId ? ` · 账号 ${selected.userId}` : ' · 游客留资（无账号）'}
              </p>

              {selected.email || selected.message ? (
                <div className="form-group">
                  <label className="form-label">查询内容</label>
                  {selected.email ? (
                    <div className="admin-lead-contact">
                      <span>电邮：{selected.email}</span>
                      <button className="btn-icon" title="复制电邮" aria-label="复制电邮" onClick={() => copyText(selected.email, '电邮')}><Copy size={15} /></button>
                    </div>
                  ) : null}
                  {selected.message ? <p className="admin-form-hint">留言：{selected.message}</p> : null}
                </div>
              ) : null}

              <div className="form-group">
                <label className="form-label">归属客户经理</label>
                <select className="form-input" value={managerId} onChange={(e) => setManagerId(e.target.value)}>
                  <option value="">未分配</option>
                  {accountManagers.map((m) => <option key={m.id} value={m.id}>{m.name} · {m.role}</option>)}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">跟进备注</label>
                <textarea
                  className="form-input"
                  rows={4}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="记录沟通结果、客户关注点与下一步"
                />
              </div>

              {selected.note ? <p className="admin-form-hint">上次记录：{selected.note}{selected.updatedAt ? `（${selected.updatedAt}）` : ''}</p> : null}
            </div>

            <div className="admin-drawer-actions">
              <button className="btn btn-md btn-secondary" onClick={saveAssignment}>保存归属与备注</button>
              {selected.status === CONSULT_LEAD_STATUS.NEW && (
                <button
                  className="btn btn-md btn-primary"
                  onClick={() => apply({ status: CONSULT_LEAD_STATUS.CONTACTED, managerId: managerId || null, note: note.trim() }, '已标记为已联系')}
                >
                  <Phone size={15} /> 标记已联系
                </button>
              )}
              {selected.status === CONSULT_LEAD_STATUS.CONTACTED && (
                <button
                  className="btn btn-md btn-primary"
                  onClick={() => apply({ status: CONSULT_LEAD_STATUS.CONVERTED, managerId: managerId || null, note: note.trim() }, '已转为客户线索跟进')}
                >
                  <CheckCircle size={15} /> 转为客户
                </button>
              )}
              {(selected.status === CONSULT_LEAD_STATUS.NEW || selected.status === CONSULT_LEAD_STATUS.CONTACTED) && (
                <button
                  className="btn btn-md btn-secondary"
                  onClick={() => {
                    if (!note.trim()) { setMsg('关闭线索需填写原因（写入跟进备注）'); return; }
                    apply({ status: CONSULT_LEAD_STATUS.CLOSED, note: note.trim() }, '线索已关闭');
                  }}
                >
                  <XCircle size={15} /> 关闭线索
                </button>
              )}
              {selected.status === CONSULT_LEAD_STATUS.CLOSED && (
                <span className="text-muted text-sm">线索已关闭，不可重新打开；重复留资请合并备注。</span>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
