import { useState } from 'react';
import { Check, Save, Send, X } from 'lucide-react';
import {
  CIES_DOC_STATUS, ciesConfig, ciesDocRequests, ciesAccounts, ciesDocTypeOf,
  getInvestorUsers, issueCiesDocRequest, sendCiesDocRequest, voidCiesDocRequest,
  updateCiesConfig, maskName, notifyCiesAppointment,
} from '../mock/data';

// 投资移民配套后台（2026-12-10）
//
// 这里不是「案件工作台」：入境申请与净资产审查都不在平台内发生。
// 运营只处理一件事——客户申请的交易文件，签发、寄送、作废，全部留痕。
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

export default function AdminCies({ admin }) {
  const [tab, setTab] = useState('orders');
  const [tick, setTick] = useState(0);
  const [msg, setMsg] = useState('');
  const [voidId, setVoidId] = useState('');
  const [voidReason, setVoidReason] = useState('');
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

  const send = (id) => {
    const res = sendCiesDocRequest(id, { operator });
    setMsg(res.ok ? '已标记寄出' : res.error);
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
    setMsg(res.ok ? '配置已保存，只影响新的核对与申请' : res.error);
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>投资移民配套</h1>
        <span className="admin-header-summary">
          {pending} 笔待签发 · 只出交易文件，不代辦入境申请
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
              <div className="admin-table-row" key={r.id}>
                <span>{nameOf(r.userId)}</span>
                <span>{ciesDocTypeOf(r.type)?.label || r.type}</span>
                <span>{r.periodLabel}</span>
                <span>{r.recipient}</span>
                <span><span className={`status-badge ${meta.cls}`}>{meta.label}</span></span>
                <span className="mono">{r.docNo || '—'}</span>
                <span>
                  {r.status === CIES_DOC_STATUS.PENDING ? (
                    <span style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm btn-primary" onClick={() => issue(r.id)}><Check size={13} /> 签发</button>
                      <button className="btn btn-sm btn-outline" onClick={() => { setVoidId(r.id); setVoidReason(''); }}><X size={13} /> 作废</button>
                    </span>
                  ) : r.status === CIES_DOC_STATUS.ISSUED ? (
                    <span style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm btn-outline" onClick={() => send(r.id)}><Send size={13} /> 寄出</button>
                      <button className="btn btn-sm btn-outline" onClick={() => { setVoidId(r.id); setVoidReason(''); }}><X size={13} /> 作废</button>
                    </span>
                  ) : (
                    <span className="text-muted text-sm">{r.status === CIES_DOC_STATUS.VOID ? (r.voidReason || '已作废') : '—'}</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* 指定账户（2026-12-10）：开户与向 CIES 办公室通报委聘，是出件的前置条件。
            账户本身以客户名义开立，运营只维护「开立 / 通报」两个状态。 */}
        <div className="admin-form-section" style={{ marginTop: 20 }}>
          <div className="admin-form-section-title">指定账户与委聘通报</div>
          <div className="admin-form-section-body">
            {ciesAccounts.length === 0 ? (
              <p className="admin-form-hint">暂无指定账户</p>
            ) : ciesAccounts.map((a) => (
              <div key={a.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: '1px solid var(--border-light)' }}>
                <span style={{ minWidth: 100 }}>{nameOf(a.userId)}</span>
                <span className="mono" style={{ minWidth: 150 }}>{a.accountNo}</span>
                <span className="text-sm">{a.openedAt} 开立</span>
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
                  {a.appointment === 'notified'
                    ? <span className="status-badge admin-status-approved">已通报</span>
                    : (
                      <button
                        className="btn btn-sm btn-outline"
                        onClick={() => {
                          const res = notifyCiesAppointment(a.userId, { operator });
                          setMsg(res.ok ? '已向 CIES 办公室通报委聘' : res.error);
                          setTick((n) => n + 1);
                        }}
                      >
                        <Send size={13} /> 通报委聘
                      </button>
                    )}
                </span>
              </div>
            ))}
          </div>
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
              保存只影响之后的核对，不回溯已签发文件。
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
        平台只出具指定账户结单、成交单据／交易确认、资金流水；净资产履行规定文件由客户聘用的执业会计师出具。
      </p>
    </div>
  );
}
