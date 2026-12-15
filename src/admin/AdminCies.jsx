import { useEffect, useState } from 'react';
import { Check, Save, Send, X } from 'lucide-react';
import {
  CIES_DOC_STATUS, ciesConfig, ciesDocRequests, ciesDocTypeOf,
  getInvestorUsers, issueCiesDocRequest, sendCiesDocRequest, voidCiesDocRequest,
  updateCiesConfig, maskName,
} from '../mock/data';
import { useDrawerFocus } from './useDrawerFocus';

// 投资移民配套后台（2026-12-10 立；2026-12-15 收敛为证明文件）
//
// 这里不是「案件工作台」：平台不开设指定账户，入境申请、净资产与获许资产资格
// 都不在平台内发生。运营只处理一件事——客户申请的本平台证明文件，签发、寄送、作废，全部留痕。
// 配置页维护官方金额与分类上限：规则会改（住宅物业 2025-09-17 才计入），
// 写死在代码里等于每次都要发版。

const STATUS_META = {
  [CIES_DOC_STATUS.PENDING]: { label: '待签发', cls: 'admin-status-pending' },
  [CIES_DOC_STATUS.ISSUED]: { label: '已签发', cls: 'admin-status-approved' },
  [CIES_DOC_STATUS.SENT]: { label: '已寄出', cls: 'admin-status-approved' },
  [CIES_DOC_STATUS.VOID]: { label: '已作废', cls: 'admin-status-rejected' },
};

const users = getInvestorUsers();
const nameOf = (userId) => {
  const u = users.find((x) => x.userId === userId || x.id === userId);
  return u ? (u.maskedName || maskName(u.name || '')) : userId;
};

const capFields = [
  ['fund', '基金 · LPF／OFC'],
  ['non_residential', '非住宅物业'],
  ['residential', '住宅物业（生效日之后）'],
];
const LANG_LABEL = { 'zh-HK': '繁體中文', en: 'English' };
const DELIVERY_LABEL = { download: 'App 内下载', mail: '邮寄正本' };

export default function AdminCies({ admin }) {
  const [tab, setTab] = useState('orders');
  const [tick, setTick] = useState(0);
  const [msg, setMsg] = useState('');
  const [voidId, setVoidId] = useState('');
  const [voidReason, setVoidReason] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [tracking, setTracking] = useState('');
  const selected = selectedId ? ciesDocRequests.find((r) => r.id === selectedId) : null;
  const drawerOpen = !!selected;
  const drawerRef = useDrawerFocus(drawerOpen, () => setSelectedId(''));
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [drawerOpen]);
  const [form, setForm] = useState(() => ({
    netAssetMin: ciesConfig.netAssetMin,
    investmentRequired: ciesConfig.investmentRequired,
    hkicAmount: ciesConfig.hkicAmount,
    residentialEligibleFrom: ciesConfig.residentialEligibleFrom,
    processingDays: ciesConfig.processingDays,
    fund: ciesConfig.caps.fund,
    non_residential: ciesConfig.caps.non_residential,
    residential: ciesConfig.caps.residential,
  }));
  const operator = admin?.name || '运营后台';

  const rows = ciesDocRequests
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  const pending = rows.filter((r) => r.status === CIES_DOC_STATUS.PENDING).length;

  const issue = (id) => {
    const res = issueCiesDocRequest(id, { operator });
    setMsg(res.ok ? `已签发 ${res.request.docNo}` : res.error);
    setTick((n) => n + 1);
  };

  const send = (id, trackNo = '') => {
    const res = sendCiesDocRequest(id, { operator, tracking: String(trackNo || '').trim() });
    setMsg(res.ok ? '已标记寄出' : res.error);
    if (res.ok) setTracking('');
    setTick((n) => n + 1);
  };

  const doVoid = () => {
    if (!voidId) return;
    const res = voidCiesDocRequest(voidId, { operator, reason: voidReason });
    setMsg(res.ok ? '已作废，痕迹保留' : res.error);
    if (res.ok) {
      setVoidId('');
      setVoidReason('');
    }
    setTick((n) => n + 1);
  };

  const saveConfig = () => {
    const res = updateCiesConfig({
      netAssetMin: form.netAssetMin,
      investmentRequired: form.investmentRequired,
      hkicAmount: form.hkicAmount,
      residentialEligibleFrom: form.residentialEligibleFrom,
      processingDays: form.processingDays,
      caps: {
        fund: form.fund,
        non_residential: form.non_residential,
        residential: form.residential,
      },
    }, { operator });
    setMsg(res.ok ? '配置已保存，只影响新的规则参考与申请' : res.error);
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>投资移民配套</h1>
        <span className="admin-header-summary">
          {pending} 笔待签发 · 只出本平台证明，不代辦入境申请
        </span>
      </div>

      <div className="segmented-control" style={{ marginBottom: 16, maxWidth: 320 }}>
        <button type="button" className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>文件工单</button>
        <button type="button" className={tab === 'config' ? 'active' : ''} onClick={() => setTab('config')}>配置</button>
      </div>

      {msg ? <div className="admin-form-hint" style={{ marginBottom: 12 }}>{msg}</div> : null}

      {tab === 'orders' ? (
        <>
        <div className="admin-table admin-table--cies">
          <div className="admin-table-header">
            <span>客户</span><span>文件类型</span><span>期间</span><span>抬头</span><span>状态</span><span>编号</span><span>操作</span>
          </div>
          {rows.length === 0 ? (
            <div className="admin-table-row"><span className="admin-table-empty">暂无文件申请</span></div>
          ) : rows.map((r) => {
            const meta = STATUS_META[r.status] || STATUS_META[CIES_DOC_STATUS.PENDING];
            return (
              <div
                className="admin-table-row"
                key={r.id}
                role="button"
                tabIndex={0}
                onClick={() => { setSelectedId(r.id); setTracking(r.tracking || ''); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(r.id); setTracking(r.tracking || ''); } }}
                style={{ cursor: 'pointer' }}
              >
                <span>{nameOf(r.userId)}</span>
                <span>{ciesDocTypeOf(r.type)?.label || r.type}</span>
                <span>{r.periodLabel}</span>
                <span>{r.recipient}</span>
                <span><span className={`status-badge ${meta.cls}`}>{meta.label}</span></span>
                <span className="mono">{r.docNo || '—'}</span>
                <span>
                  {r.status === CIES_DOC_STATUS.PENDING ? (
                    <span style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm btn-primary" onClick={(e) => { e.stopPropagation(); issue(r.id); }}><Check size={13} /> 签发</button>
                      <button className="btn btn-sm btn-outline" onClick={(e) => { e.stopPropagation(); setVoidId(r.id); setVoidReason(''); }}><X size={13} /> 作废</button>
                    </span>
                  ) : r.status === CIES_DOC_STATUS.ISSUED ? (
                    <span style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm btn-outline" onClick={(e) => { e.stopPropagation(); setSelectedId(r.id); setTracking(r.tracking || ''); }}><Send size={13} /> 寄出</button>
                      <button className="btn btn-sm btn-outline" onClick={(e) => { e.stopPropagation(); setVoidId(r.id); setVoidReason(''); }}><X size={13} /> 作废</button>
                    </span>
                  ) : (
                    <span className="text-muted text-sm">{r.status === CIES_DOC_STATUS.VOID ? (r.voidReason || '已作废') : '—'}</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        </>
      ) : (
        <div className="admin-form-section">
          <div className="admin-form-section-title">金额与时效</div>
          <div className="admin-form-section-body">
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">净资产要求（HKD）</label>
                <input className="form-input" type="number" value={form.netAssetMin} onChange={(e) => setForm((f) => ({ ...f, netAssetMin: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">投资额（HKD）</label>
                <input className="form-input" type="number" value={form.investmentRequired} onChange={(e) => setForm((f) => ({ ...f, investmentRequired: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">HKIC 组合（HKD）</label>
                <input className="form-input" type="number" value={form.hkicAmount} onChange={(e) => setForm((f) => ({ ...f, hkicAmount: e.target.value }))} />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">住宅物业计入生效日</label>
                <input className="form-input" type="date" value={form.residentialEligibleFrom} onChange={(e) => setForm((f) => ({ ...f, residentialEligibleFrom: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">出件时效（工作日，如 1–2）</label>
                <input className="form-input" value={form.processingDays} onChange={(e) => setForm((f) => ({ ...f, processingDays: e.target.value }))} />
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'config' ? (
        <div className="admin-form-section">
          <div className="admin-form-section-title">分类上限（HKD）</div>
          <div className="admin-form-section-body">
            <div className="form-row">
              {capFields.map(([key, label]) => (
                <div className="form-group" key={key}>
                  <label className="form-label">{label}</label>
                  <input className="form-input" type="number" value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
                </div>
              ))}
            </div>
            <p className="admin-form-hint">
              规则随官方修订调整（住宅物业 2025-09-17 起才计入）；上限为 0 表示该类不设上限。
              保存只影响之后的规则参考与申请，不回溯已签发文件。
            </p>
            <button className="btn btn-md btn-primary" onClick={saveConfig}><Save size={15} /> 保存配置</button>
          </div>
        </div>
      ) : null}

      {voidId ? (
        <div className="admin-form-section">
          <div className="admin-form-section-title">作废文件</div>
          <div className="admin-form-section-body">
            <div className="form-group">
              <label className="form-label">原因（保留在工单痕迹里）</label>
              <input className="form-input" value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="例如：抬头填错，需重开" />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-md btn-primary" onClick={doVoid}><X size={15} /> 确认作废</button>
              <button className="btn btn-md btn-outline" onClick={() => setVoidId('')}>取消</button>
            </div>
          </div>
        </div>
      ) : null}

      <p className="admin-form-hint" style={{ marginTop: 16 }}>
        平台只出具本平台资产证明、交易记录与资金流水；净资产与获许投资资格由客户聘用的执业会计师核证，平台不判断。
      </p>

      {drawerOpen && selected ? (
        <>
          <div className="admin-drawer-mask" onClick={() => setSelectedId('')} />
          <div className="admin-drawer" ref={drawerRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`文件申请 ${selected.id}`}>
            <div className="admin-drawer-head">
              <h3 className="admin-drawer-title"><Send size={15} /> 文件申请 · {selected.id}</h3>
              <button className="btn-icon" title="关闭" onClick={() => setSelectedId('')}><X size={18} /></button>
            </div>
            <div className="admin-drawer-body">
              <div className="card kyc-review-block">
                <h4 className="card-title">申请信息</h4>
                <div className="kyc-review-row"><span>客户</span><strong>{nameOf(selected.userId)}（{selected.userId}）</strong></div>
                <div className="kyc-review-row"><span>文件类型</span><strong>{ciesDocTypeOf(selected.type)?.label || selected.type}</strong></div>
                <div className="kyc-review-row"><span>{selected.type === 'statement' ? '基准日' : '期间'}</span><strong>{selected.type === 'statement' ? (selected.basisDate || selected.periodLabel) : `${selected.periodFrom || '—'} 至 ${selected.periodTo || '—'}`}</strong></div>
                <div className="kyc-review-row"><span>抬头</span><strong>{selected.recipient}</strong></div>
                <div className="kyc-review-row"><span>语种</span><strong>{LANG_LABEL[selected.language] || selected.language}</strong></div>
                <div className="kyc-review-row"><span>交付方式</span><strong>{DELIVERY_LABEL[selected.delivery] || selected.delivery}</strong></div>
                {selected.delivery === 'mail' ? (
                  <div className="kyc-review-row"><span>邮寄地址</span><strong style={{ whiteSpace: 'pre-wrap' }}>{selected.address || '—'}</strong></div>
                ) : null}
                <div className="kyc-review-row"><span>申请时间</span><strong>{selected.createdAt}</strong></div>
                <div className="kyc-review-row"><span>状态</span><strong>{(STATUS_META[selected.status] || STATUS_META[CIES_DOC_STATUS.PENDING]).label}</strong></div>
                {selected.docNo ? <div className="kyc-review-row"><span>文件编号</span><strong className="mono">{selected.docNo}</strong></div> : null}
                {selected.issuedAt ? <div className="kyc-review-row"><span>签发</span><strong>{selected.issuedAt} · {selected.issuedBy || '—'}</strong></div> : null}
                {selected.mailedAt ? <div className="kyc-review-row"><span>寄出</span><strong>{selected.mailedAt}{selected.tracking ? ` · 快递单号 ${selected.tracking}` : ''}</strong></div> : null}
                {selected.status === CIES_DOC_STATUS.VOID ? <div className="kyc-review-row"><span>作废原因</span><strong>{selected.voidReason || '—'}</strong></div> : null}
              </div>

              {selected.status === CIES_DOC_STATUS.PENDING ? (
                <div className="card kyc-review-block">
                  <h4 className="card-title">处理</h4>
                  <p className="admin-form-hint">核对文件类型、期间、抬头与语种后签发。签发后客户可在 App 内查看。</p>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button className="btn btn-md btn-primary" onClick={() => issue(selected.id)}><Check size={15} /> 签发</button>
                    <button className="btn btn-md btn-outline" onClick={() => { setSelectedId(''); setVoidId(selected.id); setVoidReason(''); }}><X size={15} /> 作废</button>
                  </div>
                </div>
              ) : null}

              {selected.status === CIES_DOC_STATUS.ISSUED ? (
                <div className="card kyc-review-block">
                  <h4 className="card-title">寄出正本</h4>
                  {selected.delivery === 'mail' ? (
                    <div className="kyc-review-row"><span>邮寄地址</span><strong style={{ whiteSpace: 'pre-wrap' }}>{selected.address || '—'}</strong></div>
                  ) : null}
                  <div className="form-group" style={{ marginTop: 8 }}>
                    <label className="form-label">快递单号（选填）</label>
                    <input className="form-input" value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="例如：SF1234567890" />
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button className="btn btn-md btn-primary" onClick={() => send(selected.id, tracking)}><Send size={15} /> 标记已寄出</button>
                    <button className="btn btn-md btn-outline" onClick={() => { setSelectedId(''); setVoidId(selected.id); setVoidReason(''); }}><X size={15} /> 作废</button>
                  </div>
                </div>
              ) : null}

              {Array.isArray(selected.history) && selected.history.length ? (
                <div className="card kyc-review-block">
                  <h4 className="card-title">处理记录</h4>
                  {selected.history.map((h, i) => (
                    <div className="kyc-review-row" key={`${h.type}-${i}`}>
                      <span>{h.timestamp || '—'}</span>
                      <strong>{h.actor || '—'} · {h.note || h.type}</strong>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
