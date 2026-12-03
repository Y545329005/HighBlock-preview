import { useState, useEffect } from 'react';
import { Eye, RotateCcw, Undo2, UploadCloud, ShieldCheck, ShieldX, PlayCircle, Download } from 'lucide-react';
import {
  publishApprovals, getApprovalsByTarget, getApprovalByNo, getPublishRecord,
  PUBLISH_APPROVAL_STATUS,
  approveLegalNode, rejectLegalNode, signOffRo, rejectRoNode,
  withdrawSubmission, rollbackLive, resetPublishDemo, createPublishPreviewToken,
} from '../mock/data';

// 发布审批中心（2026-11-27 · 本地闭环串行两节点，07 §3.13 / 08 §3.7.6）
// 定位：审批单流水（每轮提交一张新单，HB-PA-YYYY-NNN；同内容多行 = 历史轮次）。
// 审批操作在本页抽屉完成：法务审阅（节点1）→ RO 签发（节点2，签发即发布）；
// Maker-Checker：提交人不可审自己的单，同单两节点须不同账号（数据层硬校验，前端同步拦截）。
// ops 可提交/撤销；legal/ro 各限审本节点；super 只做运维（撤销提交/回滚），无发布按钮。
// 下架属于内容展示生命周期，入口在项目/路演内容页（2026-11-24 用户拍板）。

const STATUS_LABELS = {
  legal_reviewing: '法务审阅中',
  ro_reviewing: 'RO 签发中',
  published: '已发布',
  rejected: '已驳回',
  revoked: '已撤销',
};

const STATUS_BADGE = {
  legal_reviewing: 'admin-status-upcoming',
  ro_reviewing: 'admin-status-upcoming',
  published: 'admin-status-active',
  rejected: 'admin-status-sold',
  revoked: 'admin-status-closed',
};

// timeline 动作字典（08 §4.1.11）→ 展示文案 + 图标
const ACTION_LABELS = {
  submit: '提交审批',
  legal_approve: '法务通过',
  legal_reject: '法务驳回',
  ro_sign: 'RO 签发上线',
  ro_reject: 'RO 驳回',
  revoke: '撤销提交',
  rollback: '回滚上线',
};

const ACTION_ICONS = {
  submit: UploadCloud,
  legal_approve: ShieldCheck,
  legal_reject: ShieldX,
  ro_sign: PlayCircle,
  ro_reject: ShieldX,
  revoke: Undo2,
  rollback: RotateCcw,
};

const ROLE_LABELS = { ops: '运营', legal: '法务', ro: 'RO', super: '超管' };

const TYPE_LABELS = { project: '项目', event: '路演' };

function fmtTime(s) { return s || '—'; }

/* 时间列 = 单内最后一次流转时间（timeline 末条；候选全为 YYYY-MM-DD HH:mm:ss，字符串比较即时间比较） */
function lastTouch(act) {
  const stamps = act.timeline.map(t => t.at).filter(Boolean);
  return stamps.length ? stamps.sort().pop() : act.submittedAt;
}

/* 单内容版本 id（预览 token 绑定用）：审批单快照实时建 token，不留常驻链接 */
function versionIdOfAct(act) {
  return `pub-${act.targetType}-${act.targetId}-v${act.submissionSeq}`;
}

/* 抽屉顶部串行步骤条：提交 → 法务审阅 → RO 签发 → 发布（07 §3.13.2；串行，不再是并行会签）。
   终态（rejected/revoked）在触发节点标 error；发布门指纹拦截落 RO 节点 error，意见全文在轨迹。 */
function PublishSteps({ act }) {
  const tl = act.timeline;
  const legalEntry = tl.find(t => t.action === 'legal_approve' || t.action === 'legal_reject');
  const roEntry = tl.find(t => t.action === 'ro_sign' || t.action === 'ro_reject');
  const at = (e) => (e ? (e.at || '').slice(5, 10) : '');
  const submit = { label: '提交', state: 'done', meta: (act.submittedAt || '').slice(5, 10) };
  let legal = { label: '法务审阅', state: 'todo', meta: '' };
  let ro = { label: 'RO 签发', state: 'todo', meta: '' };
  let publish = { label: '发布', state: 'todo', meta: '待发布' };
  if (act.status === 'legal_reviewing') { legal = { label: '法务审阅', state: 'current', meta: '审阅中' }; }
  if (act.status === 'ro_reviewing') {
    legal = { label: '法务审阅', state: 'done', meta: legalEntry ? at(legalEntry) : '已通过' };
    ro = { label: 'RO 签发', state: 'current', meta: '待签发' };
  }
  if (act.status === 'published') {
    legal = { label: '法务审阅', state: 'done', meta: legalEntry ? at(legalEntry) : '已通过' };
    ro = { label: 'RO 签发', state: 'done', meta: roEntry ? at(roEntry) : '已签发' };
    publish = { label: '发布', state: 'done', meta: (act.publishedAt || '').slice(5, 10) };
  }
  if (act.status === 'rejected') {
    const isRoReject = tl.some(t => t.action === 'ro_reject');
    const rejEntry = tl.find(t => t.action === 'legal_reject' || t.action === 'ro_reject');
    if (isRoReject) {
      legal = { label: '法务审阅', state: legalEntry ? 'done' : 'todo', meta: legalEntry ? at(legalEntry) : '' };
      ro = { label: 'RO 签发', state: 'error', meta: `驳回 · ${at(roEntry)}` };
    } else {
      legal = { label: '法务审阅', state: 'error', meta: `驳回 · ${at(rejEntry)}` };
    }
    publish = { label: '发布', state: 'todo', meta: '未发布' };
  }
  if (act.status === 'revoked') {
    const revEntry = tl.find(t => t.action === 'revoke');
    publish = { label: '发布', state: 'todo', meta: '已撤销' };
    if (legalEntry) legal = { label: '法务审阅', state: 'done', meta: at(legalEntry) };
    ro = { label: 'RO 签发', state: 'todo', meta: revEntry ? `撤销于 ${at(revEntry)}` : '' };
  }
  const nodeCls = (n) => `special-step special-step--${n.state}`;
  return (
    <div className="special-steps pub-steps" aria-label="审批进度（串行两节点）">
      <div className={nodeCls(submit)}><span className="special-step-dot" /><span><span className="special-step-label">{submit.label}</span>{submit.meta ? <span className="special-step-meta">{submit.meta}</span> : null}</span></div>
      <span className={`special-step-line pub-steps-line${submit.state === 'done' ? ' special-step-line--done' : ''}`} />
      <div className={nodeCls(legal)}><span className="special-step-dot" /><span><span className="special-step-label">{legal.label}</span>{legal.meta ? <span className="special-step-meta">{legal.meta}</span> : null}</span></div>
      <span className={`special-step-line pub-steps-line${legal.state === 'done' ? ' special-step-line--done' : ''}`} />
      <div className={nodeCls(ro)}><span className="special-step-dot" /><span><span className="special-step-label">{ro.label}</span>{ro.meta ? <span className="special-step-meta">{ro.meta}</span> : null}</span></div>
      <span className={`special-step-line pub-steps-line${ro.state === 'done' ? ' special-step-line--done' : ''}`} />
      <div className={nodeCls(publish)}><span className="special-step-dot" /><span><span className="special-step-label">{publish.label}</span>{publish.meta ? <span className="special-step-meta">{publish.meta}</span> : null}</span></div>
    </div>
  );
}

/* 单轨迹（append-only）：动作、账号、角色、意见全文、当时指纹（合规铁律 ②，意见只在此讲一次） */
function ApprovalTrail({ act }) {
  if (!act.timeline.length) return <div className="text-muted text-sm">暂无审批轨迹</div>;
  return (
    <div className="pub-timeline">
      {act.timeline.map((t, i) => {
        const Icon = ACTION_ICONS[t.action] || ShieldCheck;
        return (
          <div className="pub-timeline-item" key={`${t.at}-${i}`}>
            <span className="pub-timeline-icon"><Icon size={14} /></span>
            <div className="pub-timeline-body">
              <div className="pub-timeline-head">
                <strong>{ACTION_LABELS[t.action] || t.action}</strong>
                <span className="text-muted text-sm">{t.account} · {ROLE_LABELS[t.role] || t.role}</span>
                <span className="pub-timeline-time">{fmtTime(t.at)}</span>
              </div>
              {t.comment && <div className="pub-opinion">{t.comment}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* 按单导出轨迹（D4 拍板）：自包含 HTML 轨迹单（单号/标题/版本/状态/全量 timeline/指纹/导出时间） */
function exportTrailHtml(act) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rows = act.timeline.map(t => `<tr>
    <td>${esc(t.at)}</td><td>${esc(t.account)}</td><td>${esc(ROLE_LABELS[t.role] || t.role)}</td>
    <td>${esc(ACTION_LABELS[t.action] || t.action)}</td><td>${esc(t.comment || '—')}</td>
    <td class="fp">${esc(String(t.contentFingerprint || '—').slice(0, 16))}</td></tr>`).join('');
  return `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>发布审批轨迹 ${esc(act.no)}</title><style>
    body{font:14px/1.7 -apple-system,'PingFang SC','Microsoft YaHei',sans-serif;color:#1a1a1a;background:#fff;margin:32px auto;max-width:760px}
    h1{font-size:18px;margin:0 0 4px}.meta{color:#666;font-size:12px;margin-bottom:18px}
    table{border-collapse:collapse;width:100%;margin-top:12px}
    th,td{border:1px solid #e3e3e3;padding:6px 10px;text-align:left;vertical-align:top;font-size:13px}
    th{background:#f7f7f7;color:#666;font-weight:500;white-space:nowrap}
    td.fp{font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#888}
    .kv{font-size:13px;color:#444;margin:2px 0}.foot{margin-top:24px;padding-top:10px;border-top:1px solid #eee;color:#999;font-size:12px}
  </style></head><body>
    <h1>发布审批轨迹单</h1>
    <div class="meta">导出时间 ${esc(new Date().toLocaleString('zh-CN'))} · 本单由内容发布审批系统导出，轨迹 append-only 留痕</div>
    <div class="kv"><b>单号：</b>${esc(act.no)} · <b>版本：</b>v${esc(act.submissionSeq)} · <b>状态：</b>${esc(STATUS_LABELS[act.status] || act.status)}</div>
    <div class="kv"><b>内容：</b>[${esc(TYPE_LABELS[act.targetType] || act.targetType)}] ${esc(act.targetTitle)}</div>
    <div class="kv"><b>提交人：</b>${esc(act.submittedByName || act.submittedBy)} · ${esc(act.submittedAt)}</div>
    <div class="kv"><b>提交说明：</b>${esc(act.changeSummary || '—')}</div>
    <div class="kv"><b>内容指纹：</b>${esc(act.contentFingerprint || '—')}</div>
    <table><thead><tr><th>时间</th><th>账号</th><th>角色</th><th>动作</th><th>意见</th><th>当时指纹</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="foot">HighBlock 内容发布审批 · ${esc(act.no)} · 签发即发布（RO 终签）</div>
  </body></html>`;
}

function downloadTrail(act) {
  const blob = new Blob([exportTrailHtml(act)], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `发布审批轨迹-${act.no}.html`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function AdminPublish({ admin = null, navigate = () => {} }) {
  const [, setRefresh] = useState(0);
  const [filter, setFilter] = useState('all');
  const [detailNo, setDetailNo] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null); // { label, run }
  const [comment, setComment] = useState('');
  const [flash, setFlash] = useState(null); // { tone: 'ok'|'err', text }

  const refresh = () => { setComment(''); setRefresh(v => v + 1); };
  const isSuper = admin?.role === 'super';
  const isLegal = admin?.role === 'legal';
  const isRo = admin?.role === 'ro';
  const canWithdraw = admin?.role === 'super' || admin?.role === 'ops'; // 撤销是提交侧动作（ops/super）
  const myUsername = admin?.username || '';

  useEffect(() => {
    if (!flash) return undefined;
    const timer = setTimeout(() => setFlash(null), 3500);
    return () => clearTimeout(timer);
  }, [flash]);

  const notify = (ok, text) => setFlash(ok ? { tone: 'ok', text } : { tone: 'err', text });

  // 审批单流水（倒序 = 最新在上；列表行 = 审批单，同内容多行即历史轮次）
  const acts = [...publishApprovals].sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
  const countBy = (st) => acts.filter(a => a.status === st).length;
  const filtered = filter === 'all' ? acts : acts.filter(a => a.status === filter);
  const detailAct = detailNo ? getApprovalByNo(detailNo) : null;
  const historyActs = detailAct ? getApprovalsByTarget(detailAct.targetType, detailAct.targetId) : [];  // Maker-Checker 前端同源拦截（数据层仍有硬校验兜底）
  const isSubmitter = (act) => act.submittedBy === myUsername;
  // 当前账号能否审这张单的当前节点（角色 + 节点 + 提交人 + 两节点异号全过才可审）
  const canActNow = (act) => {
    if (!act) return false;
    if (act.status === PUBLISH_APPROVAL_STATUS.LEGAL_REVIEWING) {
      return isLegal && !isSubmitter(act);
    }
    if (act.status === PUBLISH_APPROVAL_STATUS.RO_REVIEWING) {
      if (!isRo || isSubmitter(act)) return false;
      const legalEntry = act.timeline.find(t => t.action === 'legal_approve');
      return !legalEntry || legalEntry.account !== myUsername; // 法务节点账号 ≠ 本账号
    }
    return false;
  };

  /* 生成一次性预览链接（10 分钟 TTL）并新开预览页：token 绑定审批单快照实时创建 */
  const openPreview = (act) => {
    if (!act || !act.payloadSnapshot) return;
    const token = createPublishPreviewToken(act.targetType, act.targetId, act.payloadSnapshot, versionIdOfAct(act));
    const base = `${window.location.origin}${window.location.pathname}`;
    window.open(`${base}#publish-preview/${token}`, '_blank');
  };

  const runAction = (label, fn) => setConfirmAction({ label, fn });
  const doConfirmed = () => {
    if (confirmAction) {
      const res = confirmAction.fn();
      if (res && res.ok === false) notify(false, res.error || '操作失败');
      else notify(true, `${confirmAction.label}完成`);
    }
    setConfirmAction(null);
    refresh();
  };

  /* 审批动作（意见从抽屉动作区 textarea 取；驳回必填意见在 UI 与数据层双重校验） */
  const actNow = (act, kind, label) => {
    const text = comment.trim();
    if ((kind === 'legal_reject' || kind === 'ro_reject') && !text) {
      notify(false, '驳回必须附意见（作为退回修改依据）');
      return;
    }
    const map = {
      legal_approve: () => approveLegalNode(act.no, { operator: admin?.name || '', operatorUsername: myUsername, comment: text }),
      legal_reject: () => rejectLegalNode(act.no, { operator: admin?.name || '', operatorUsername: myUsername, comment: text }),
      ro_sign: () => signOffRo(act.no, { operator: admin?.name || '', operatorUsername: myUsername, comment: text }),
      ro_reject: () => rejectRoNode(act.no, { operator: admin?.name || '', operatorUsername: myUsername, comment: text }),
    };
    runAction(label, map[kind]);
  };

  const handleWithdraw = (act) => {
    runAction('撤销提交', () => withdrawSubmission(act.targetType, act.targetId, { operator: admin?.name || '运营', operatorUsername: myUsername || 'ops' }));
  };
  const handleRollback = (act) => {
    runAction('回滚上一版', () => rollbackLive(act.targetType, act.targetId, { operator: admin?.name || '超级管理员', operatorUsername: myUsername || 'super' }));
  };
  const handleReset = () => {
    runAction('重置演示数据', () => resetPublishDemo({ operator: admin?.name || '超级管理员' }));
  };

  const filterTabs = [
    { value: 'all', label: `全部 ${acts.length}` },
    { value: 'legal_reviewing', label: `法务审阅中 ${countBy('legal_reviewing')}` },
    { value: 'ro_reviewing', label: `RO 签发中 ${countBy('ro_reviewing')}` },
    { value: 'published', label: `已发布 ${countBy('published')}` },
    { value: 'rejected', label: `已驳回 ${countBy('rejected')}` },
    { value: 'revoked', label: `已撤销 ${countBy('revoked')}` },
  ];

  return (    <div className="admin-page">
      <div className="admin-page-header">
        <h1>发布审批</h1>
        <span className="text-muted admin-header-summary">法务审阅 → RO 签发即发布 · 审批与轨迹按单留痕（HB-PA）</span>
        {isSuper && (
          <button className="btn btn-md btn-outline" onClick={handleReset} title="重置发布审批演示数据（含审批单与单号计数器）">
            <RotateCcw size={15} /> 重置演示
          </button>
        )}
      </div>

      {flash && (
        <div className={`admin-form-hint ${flash.tone === 'err' ? 'admin-form-hint-warning' : ''}`}>
          {flash.text}
        </div>
      )}

      <div className="admin-filter-row">
        {filterTabs.map(f => (
          <button
            key={f.value}
            className={`admin-filter-btn ${filter === f.value ? 'active' : ''}`}
            onClick={() => setFilter(f.value)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="admin-table admin-table--publish">
        <div className="admin-table-header">
          <span className="col-name">内容 / 单号</span>
          <span className="pub-col-state">状态</span>
          <span className="pub-col-submitter">提交人</span>
          <span className="pub-col-time">最后流转</span>
          <span className="col-actions">操作</span>
        </div>
        {filtered.map(act => (
          <div key={act.no} className="admin-table-row" {...{ onClick: () => setDetailNo(act.no) }}>
            <span className="col-name">
              <strong title={act.targetTitle}>{act.targetTitle || '—'} · v{act.submissionSeq}</strong>
              <span className="pub-no text-muted text-sm">{act.no} · {TYPE_LABELS[act.targetType] || act.targetType}</span>
            </span>
            <span className="pub-col-state">
              <span className={`status-badge ${STATUS_BADGE[act.status] || 'admin-status-closed'}`}>{STATUS_LABELS[act.status] || act.status}</span>
            </span>
            <span className="pub-col-submitter text-sm" title={act.submittedByName || act.submittedBy}>{act.submittedByName || act.submittedBy || '—'}</span>
            <span className="pub-col-time text-sm">{fmtTime(lastTouch(act))}</span>
            <span className="col-actions">
              {act.status === 'legal_reviewing' || act.status === 'ro_reviewing' ? (
                canWithdraw && (
                  <button className="btn-icon" title="撤销提交" aria-label="撤销提交" onClick={(e) => { e.stopPropagation(); handleWithdraw(act); }}>
                    <Undo2 size={16} />
                  </button>
                )
              ) : null}
              <button className="btn-icon" title="查看详情" aria-label="查看详情" onClick={(e) => { e.stopPropagation(); setDetailNo(act.no); }}>
                <Eye size={16} />
              </button>
            </span>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的审批单</span></div>
        )}
      </div>

      {/* 详情抽屉：审批动作 + 轨迹 + 历史轮 */}
      {detailAct && (
        <>
          <div className="admin-drawer-mask" onClick={() => { setDetailNo(null); setComment(''); }} />
          <div className="admin-drawer" role="dialog" aria-label={`审批单详情：${detailAct.targetTitle || ''}`}>
            <div className="admin-drawer-head">
              <div className="pub-drawer-heading">
                <h3 className="admin-drawer-title">{detailAct.targetTitle} · v{detailAct.submissionSeq}</h3>
                <span className={`status-badge ${STATUS_BADGE[detailAct.status] || 'admin-status-closed'}`}>
                  {STATUS_LABELS[detailAct.status]}
                </span>
              </div>
              <button className="btn-icon" title="关闭" onClick={() => { setDetailNo(null); setComment(''); }}>✕</button>
            </div>
            <div className="admin-drawer-body">
              <PublishSteps act={detailAct} />

              <div className="pub-meta-row text-muted">
                {detailAct.no} · {TYPE_LABELS[detailAct.targetType] || detailAct.targetType} · 提交人 {detailAct.submittedByName || detailAct.submittedBy} · {fmtTime(detailAct.submittedAt)}
              </div>
              <div className="pub-meta-row text-muted">提交说明：{detailAct.changeSummary || '—'}</div>
              {/* 终态单预览入口；审批中的预览在下方「审批操作」区 */}
              {detailAct.payloadSnapshot && detailAct.status !== 'legal_reviewing' && detailAct.status !== 'ro_reviewing' && (
                <div className="pub-meta-row">
                  <button className="btn btn-md btn-secondary" onClick={() => openPreview(detailAct)}>
                    <Eye size={15} /> 预览（投资人视角 · v{detailAct.submissionSeq} 快照）
                  </button>
                </div>
              )}

              {/* 审批动作区：预览（看内容）→ 意见 → 通过/驳回，任务路径一条线；意见通过可省略、驳回必填 */}
              {(detailAct.status === 'legal_reviewing' || detailAct.status === 'ro_reviewing') && (
                <div className="pub-section">
                  <div className="pub-section-title">审批操作</div>
                  {detailAct.payloadSnapshot && (
                    <button className="btn btn-md btn-secondary pub-preview" onClick={() => openPreview(detailAct)}>
                      <Eye size={15} /> 预览（投资人视角 · v{detailAct.submissionSeq} 快照）
                    </button>
                  )}
                  {canActNow(detailAct) ? (
                    <div className="pub-actor">
                      <textarea
                        className="pub-actor-comment admin-input"
                        rows={2}
                        placeholder={detailAct.status === 'legal_reviewing' ? '审阅意见（通过可留空）' : '签发/驳回意见（通过可留空）'}
                        value={comment}
                        onChange={e => setComment(e.target.value)}
                      />
                      {detailAct.status === 'legal_reviewing' ? (
                        <div className="pub-actor-btns">
                          <button className="btn btn-md btn-primary" onClick={() => actNow(detailAct, 'legal_approve', '法务通过')}>通过，转 RO 签发</button>
                          <button className="btn btn-md btn-outline" onClick={() => actNow(detailAct, 'legal_reject', '法务驳回')}>驳回</button>
                        </div>
                      ) : (
                        <div className="pub-actor-btns">
                          <button className="btn btn-md btn-primary" onClick={() => actNow(detailAct, 'ro_sign', 'RO 签发上线')}>签发上线</button>
                          <button className="btn btn-md btn-outline" onClick={() => actNow(detailAct, 'ro_reject', 'RO 驳回')}>驳回</button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-muted text-sm pub-actor-hint">
                      {isSubmitter(detailAct)
                        ? '您是本单提交人，不可审批自己的单'
                        : `本节点由${detailAct.status === 'legal_reviewing' ? '法务' : 'RO'}角色账号审批，您当前无权操作`}
                    </div>
                  )}
                  {canWithdraw && (
                    <button className="btn btn-md btn-outline pub-actor-extra" onClick={() => handleWithdraw(detailAct)}>
                      <Undo2 size={15} /> 撤销提交（内容回草稿）
                    </button>
                  )}
                </div>
              )}

              {/* 唯一一处事实轨迹：节点意见、时间、终态、发布/撤销全在这里讲一次 */}
              <div className="pub-section">
                <div className="pub-section-title pub-section-head">
                  <span>审批轨迹</span>
                  <button className="pub-export-link" onClick={() => downloadTrail(detailAct)} title="导出轨迹单（HTML）">
                    <Download size={14} /> 导出
                  </button>
                </div>
                <ApprovalTrail act={detailAct} />
              </div>

              {/* 运维动作：仅 super 且该内容档案有可回滚源（prevLive / archived）时出现 */}
              {(() => {
                const rec = detailAct ? getPublishRecord(detailAct.targetType, detailAct.targetId) : null;
                if (!isSuper || !rec || (!rec.prevLive && !rec.archived)) return null;
                return (
                  <div className="pub-actions">
                    <button className="btn btn-md btn-outline" onClick={() => handleRollback(detailAct)} title={rec.prevLive ? '线上版本回退到上一在线版本' : '将上一在线版本重新上线'}>
                      <RotateCcw size={15} /> 回滚上一版
                    </button>
                  </div>
                );
              })()}

              {/* 历史轮回看：同内容全部审批单（每轮一单，append-only） */}
              {historyActs.length > 1 && (
                <div className="pub-section">
                  <div className="pub-section-title">同内容历史单（{historyActs.length} 轮）</div>
                  <div className="pub-history">
                    {historyActs.map(h => (
                      <button
                        key={h.no}
                        className={`pub-history-row${h.no === detailAct.no ? ' is-current' : ''}`}
                        onClick={() => { setDetailNo(h.no); setComment(''); }}
                      >
                        <span className="pub-history-no">{h.no}</span>
                        <span className="text-muted text-sm">v{h.submissionSeq} · {fmtTime(h.submittedAt)}</span>
                        <span className={`status-badge ${STATUS_BADGE[h.status] || 'admin-status-closed'}`}>{STATUS_LABELS[h.status] || h.status}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* 确认弹层（审批动作/撤销/回滚/重置的二次确认） */}
      {confirmAction && (
        <>
          <div className="admin-drawer-mask" onClick={() => setConfirmAction(null)} />
          <div className="pub-confirm" role="alertdialog" aria-label={confirmAction.label}>
            <h4>{confirmAction.label}</h4>
            <p className="text-muted text-sm">
              {confirmAction.label === '重置演示数据'
                ? '将清空审批单与发布档案（含单号计数器），恢复到初始演示种子。'
                : confirmAction.label === 'RO 签发上线'
                  ? '签发即发布：指纹复验通过后新版本立即上线（旧版留档可回滚）。'
                  : confirmAction.label === '回滚上一版'
                    ? '将线上内容回退到上一在线版本，回滚动作记入轨迹。'
                    : `确认执行「${confirmAction.label}」？`}
            </p>
            <div className="pub-confirm-actions">
              <button className="btn btn-md btn-secondary" onClick={() => setConfirmAction(null)}>取消</button>
              <button className="btn btn-md btn-primary" onClick={doConfirmed}>确认</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
