import { useEffect, useState } from 'react';
import { Check, Save, X, Ban, Search } from 'lucide-react';
import {
  conversionOrders, conversionConfig, CONVERSION_STATUS,
  approveConversionOrder, rejectConversionOrder, updateConversionConfig,
  getInvestorUsers,
} from '../mock/data';
import { useDrawerFocus } from './useDrawerFocus';

// 数法转换后台（2026-12-10；2026-12-16 补齐来源 / 执行者与详情抽屉）
// 订单页与配置页同一页：运营处理的是「一笔待复核」，财务调的是「点差/手续费/限额」，都是低频动作。
// 状态映射与来源标记见 PRD ADMIN v1.5.3 / §6.28：常规单来源为空；VATP 两条来源单可筛选、可区分。
const STATUS_META = {
  [CONVERSION_STATUS.PENDING]: { label: '待复核', cls: 'admin-status-pending' },
  [CONVERSION_STATUS.PROCESSING]: { label: '执行中', cls: 'admin-status-upcoming' },
  [CONVERSION_STATUS.COMPLETED]: { label: '已完成', cls: 'admin-status-approved' },
  [CONVERSION_STATUS.REJECTED]: { label: '未通过', cls: 'admin-status-rejected' },
};

const DIR_LABEL = {
  crypto_to_fiat: '数币兑法币',
  fiat_to_crypto: '法币兑数币',
};

// 来源标记（PRD v1.5.3）：常规单来源为空；VATP 两条腿与旧出金回落各有来源，
// 后台列表按来源列区分并可筛选，执行者取 order.operator（旧快照无该字段时从处理记录回退）。
const SOURCE_META = {
  '': { label: '常规转换' },
  'vatp-cashout': { label: 'VATP 出金' },
  'vatp-auto-convert': { label: '自动兑换' },
  'fiat-withdraw': { label: '出金转数币' },
};
const SOURCE_FILTERS = [
  ['all', '全部来源'],
  ['', '常规转换'],
  ['vatp-cashout', 'VATP 出金'],
  ['vatp-auto-convert', '自动兑换'],
  ['fiat-withdraw', '出金转数币'],
];
const STATUS_FILTERS = [
  [CONVERSION_STATUS.PENDING, '待复核'],
  [CONVERSION_STATUS.PROCESSING, '执行中'],
  [CONVERSION_STATUS.COMPLETED, '已完成'],
  [CONVERSION_STATUS.REJECTED, '未通过'],
  ['all', '全部'],
];
const sourceMeta = (r) => SOURCE_META[r.source || ''] || { label: r.source };
const operatorOf = (r) => {
  if (r.operator) return r.operator;
  const hist = Array.isArray(r.history) ? r.history : [];
  for (let i = hist.length - 1; i >= 0; i -= 1) {
    const actor = hist[i]?.actor;
    if (actor && actor !== 'user') return actor;
  }
  return '—';
};

const fmt = (v) => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 4 });

export default function AdminConvert({ admin, navigate, detailId }) {
  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState('orders');
  const [statusFilter, setStatusFilter] = useState(CONVERSION_STATUS.PENDING);
  const [sourceFilter, setSourceFilter] = useState('all');
  const [rejectReason, setRejectReason] = useState('');
  const [form, setForm] = useState(() => ({
    spreadPct: conversionConfig.spreadPct,
    feePct: conversionConfig.feePct,
    quoteTtlSec: conversionConfig.quoteTtlSec,
    'USDT-HKD': conversionConfig.rates['USDT-HKD'],
    'USDC-HKD': conversionConfig.rates['USDC-HKD'],
    'USDT-USD': conversionConfig.rates['USDT-USD'],
    'USDC-USD': conversionConfig.rates['USDC-USD'],
  }));
  const [msg, setMsg] = useState('');
  const operator = admin?.name || '运营后台';

  const selected = detailId ? conversionOrders.find((o) => o.id === detailId) : null;
  const drawerOpen = !!selected;
  const closeDrawer = () => { if (navigate) navigate('#admin/convert'); };
  const openDrawer = (id) => {
    setMsg('');
    setRejectReason('');
    if (navigate) navigate(`#admin/convert/${id}`);
  };
  const drawerRef = useDrawerFocus(drawerOpen, closeDrawer);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [drawerOpen]);

  const pending = conversionOrders.filter((o) => o.status === CONVERSION_STATUS.PENDING).length;
  const users = getInvestorUsers();
  const userNameOf = (uid) => users.find((u) => (u.userId || u.id) === uid)?.name || uid;

  const approve = (id) => {
    const res = approveConversionOrder(id, { operator });
    setMsg(res.ok ? '已通过并执行，余额与冻结已同步' : res.error);
    setTick((n) => n + 1);
  };

  const reject = (id) => {
    if (!id) return;
    const reason = rejectReason.trim();
    if (!reason) { setMsg('驳回需填写原因，客户会在资金明细中看到'); return; }
    const res = rejectConversionOrder(id, { operator, reason });
    if (res.ok === false) { setMsg(res.error || '驳回失败'); return; }
    setMsg('已驳回，冻结已释放');
    setRejectReason('');
    setTick((n) => n + 1);
    closeDrawer();
  };

  const saveConfig = () => {
    const res = updateConversionConfig({
      spreadPct: form.spreadPct,
      feePct: form.feePct,
      quoteTtlSec: form.quoteTtlSec,
      rates: {
        'USDT-HKD': form['USDT-HKD'],
        'USDC-HKD': form['USDC-HKD'],
        'USDT-USD': form['USDT-USD'],
        'USDC-USD': form['USDC-USD'],
      },
    }, { operator });
    setMsg(res.ok ? '转换配置已保存' : res.error);
  };

  const rows = conversionOrders
    .filter((r) => (statusFilter === 'all' || r.status === statusFilter)
      && (sourceFilter === 'all' || (r.source || '') === sourceFilter))
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>数法转换</h1>
        <span className="admin-header-summary">{pending} 笔待复核 · 点差/费率/汇率改后只影响新单</span>
      </div>

      <div className="segmented-control" style={{ marginBottom: 16, maxWidth: 320 }}>
        <button type="button" className={tab === 'orders' ? 'active' : ''} onClick={() => setTab('orders')}>订单</button>
        <button type="button" className={tab === 'config' ? 'active' : ''} onClick={() => setTab('config')}>配置</button>
      </div>

      {msg ? <div className="admin-form-hint" style={{ marginBottom: 12 }}>{msg}</div> : null}

      {tab === 'orders' ? (
        <>
          <div className="admin-filter-row" role="group" aria-label="按状态筛选">
            {STATUS_FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`admin-filter-btn ${statusFilter === key ? 'active' : ''}`}
                onClick={() => setStatusFilter(key)}
              >
                {label}{key === CONVERSION_STATUS.PENDING && pending > 0 ? ` (${pending})` : ''}
              </button>
            ))}
          </div>
          <div className="admin-filter-row" role="group" aria-label="按来源筛选">
            {SOURCE_FILTERS.map(([key, label]) => (
              <button
                key={key || 'regular'}
                type="button"
                className={`admin-filter-btn ${sourceFilter === key ? 'active' : ''}`}
                onClick={() => setSourceFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="admin-table admin-table--convert">
            <div className="admin-table-header">
              <span>单号 / 提交时间</span><span>客户</span><span>来源 / 执行者</span><span>方向 / 有效汇率</span><span>卖出 → 预计到账</span><span>状态</span><span>操作</span>
            </div>
            {rows.length === 0 ? (
              <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的数法转换订单</span></div>
            ) : rows.map((r) => {
              const meta = STATUS_META[r.status] || STATUS_META[CONVERSION_STATUS.PENDING];
              return (
                <div
                  className="admin-table-row"
                  key={r.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDrawer(r.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDrawer(r.id); } }}
                >
                  <span className="mono">
                    {r.businessNo}
                    <span className="text-muted text-sm" style={{ display: 'block' }}>{r.createdAt}</span>
                  </span>
                  <span>{userNameOf(r.userId)}</span>
                  <span>
                    {sourceMeta(r).label}
                    <span className="text-muted text-sm" style={{ display: 'block' }}>{operatorOf(r)}</span>
                  </span>
                  <span>
                    {DIR_LABEL[r.direction]} · {r.direction === 'crypto_to_fiat' ? `${r.asset}/${r.fiat}` : `${r.fiat}/${r.asset}`}
                    <span className="text-muted text-sm" style={{ display: 'block' }}>有效汇率 {fmt(r.effectiveRate)}</span>
                  </span>
                  <span className="admin-num">
                    {r.direction === 'crypto_to_fiat' ? `${fmt(r.amount)} ${r.asset}` : `${fmt(r.amount)} ${r.fiat}`}
                    <span className="text-muted text-sm" style={{ display: 'block' }}>
                      → {r.direction === 'crypto_to_fiat' ? `${fmt(r.receive)} ${r.fiat}` : `${fmt(r.receive)} ${r.asset}`}
                    </span>
                  </span>
                  <span><span className={`status-badge ${meta.cls}`}>{meta.label}</span></span>
                  <span>
                    <button
                      type="button"
                      className="btn-icon"
                      title={r.status === CONVERSION_STATUS.PENDING ? '复核' : '查看详情'}
                      aria-label={r.status === CONVERSION_STATUS.PENDING ? '复核' : '查看详情'}
                      onClick={(e) => { e.stopPropagation(); openDrawer(r.id); }}
                    >
                      <Search size={15} />
                    </button>
                  </span>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="admin-form-section">
          <div className="admin-form-section-title">报价与费用</div>
          <div className="admin-form-section-body">
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">点差（%）</label>
                <input className="form-input" type="number" step="0.01" value={form.spreadPct} onChange={(e) => setForm((f) => ({ ...f, spreadPct: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">手续费（%）</label>
                <input className="form-input" type="number" step="0.01" value={form.feePct} onChange={(e) => setForm((f) => ({ ...f, feePct: e.target.value }))} />
              </div>
              <div className="form-group">
                <label className="form-label">报价有效期（秒）</label>
                <input className="form-input" type="number" value={form.quoteTtlSec} onChange={(e) => setForm((f) => ({ ...f, quoteTtlSec: e.target.value }))} />
              </div>
            </div>
            <div className="form-row">
              {[['USDT-HKD', 'USDT / HKD'], ['USDC-HKD', 'USDC / HKD'], ['USDT-USD', 'USDT / USD'], ['USDC-USD', 'USDC / USD']].map(([key, label]) => (
                <div className="form-group" key={key}>
                  <label className="form-label">{label}</label>
                  <input className="form-input" type="number" step="0.0001" value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
                </div>
              ))}
            </div>
            <p className="admin-form-hint">有效汇率 = 参考汇率 × (1 − 点差)；手续费按换得金额计；网络费固定扣在数币侧。</p>
            <button className="btn btn-md btn-primary" onClick={saveConfig}><Save size={15} /> 保存配置</button>
          </div>
        </div>
      )}

      {drawerOpen && <div className="admin-drawer-mask" onClick={closeDrawer} />}
      {drawerOpen && selected ? (
        <div className="admin-drawer" ref={drawerRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`数法转换 ${selected.businessNo}`}>
          <div className="admin-drawer-head">
            <h3 className="admin-drawer-title">数法转换 · {selected.businessNo}</h3>
            <button className="btn-icon" onClick={closeDrawer} aria-label="关闭"><X size={18} /></button>
          </div>
          <div className="admin-drawer-body">
            <div className="admin-kv">
              <span>状态</span><strong>{(STATUS_META[selected.status] || STATUS_META[CONVERSION_STATUS.PENDING]).label}</strong>
              <span>客户</span><strong>{userNameOf(selected.userId)}（{selected.userId}）</strong>
              <span>来源</span><strong>{sourceMeta(selected).label}</strong>
              <span>执行者</span><strong>{operatorOf(selected)}</strong>
              <span>方向与币对</span><strong>{DIR_LABEL[selected.direction]} · {selected.asset} / {selected.fiat}</strong>
              <span>卖出金额</span><strong>{fmt(selected.amount)} {selected.direction === 'crypto_to_fiat' ? selected.asset : selected.fiat}</strong>
              <span>预计到账</span><strong>{fmt(selected.receive)} {selected.direction === 'crypto_to_fiat' ? selected.fiat : selected.asset}</strong>
              <span>参考汇率</span><strong>{fmt(selected.rate)}</strong>
              <span>有效汇率</span><strong>{fmt(selected.effectiveRate)}</strong>
              <span>点差</span><strong>{fmt(selected.spreadPct)}%</strong>
              <span>手续费</span><strong>{fmt(selected.feeAmount)} {selected.feeUnit || ''}</strong>
              <span>网络费</span><strong>{fmt(selected.networkFee)}</strong>
              <span>收款方式</span>
              <strong>
                {selected.cardLabel || selected.addressLabel
                  || (selected.direction === 'crypto_to_fiat' ? `平台法币钱包 · ${selected.fiat}` : '—')}
              </strong>
              <span>业务编号</span><strong className="date-iso">{selected.businessNo}</strong>
              <span>申请时间</span><strong>{selected.createdAt || '—'}</strong>
              <span>完成时间</span><strong>{selected.status === CONVERSION_STATUS.COMPLETED || selected.status === CONVERSION_STATUS.REJECTED ? (selected.updatedAt || '—') : '—'}</strong>
              {selected.rejectReason ? (<><span>驳回原因</span><strong>{selected.rejectReason}</strong></>) : null}
            </div>

            <h4 className="admin-drawer-subtitle">处理记录</h4>
            <div className="admin-kv">
              {(selected.history || []).map((h, i) => (
                <HistoryRow key={i} time={h.timestamp} actor={h.actor} note={h.note} />
              ))}
            </div>

            {msg ? <p className="form-error" style={{ marginBottom: 12 }}>{msg}</p> : null}

            {selected.status === CONVERSION_STATUS.PENDING ? (
              <>
                <label className="admin-field" style={{ display: 'block', marginBottom: 16 }}>
                  <span className="text-muted text-sm">驳回原因（驳回必填，客户可见）</span>
                  <textarea
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    style={{ width: '100%', marginTop: 6 }}
                    placeholder="例如：资金来源核验未通过"
                  />
                </label>
                <div className="admin-drawer-actions">
                  <button className="btn btn-secondary btn-sm" onClick={() => reject(selected.id)}>
                    <Ban size={14} /> 驳回
                  </button>
                  <button className="btn btn-primary btn-sm" onClick={() => approve(selected.id)}>
                    <Check size={14} /> 通过并执行
                  </button>
                </div>
              </>
            ) : (
              <p className="text-muted text-sm">该转换单已处理，不可再复核。</p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

// 处理记录行：时间 / 操作人 / 说明；打开抽屉即可追溯复核链路（PRD §6.28）。
function HistoryRow({ time, actor, note }) {
  return (
    <>
      <span>{time || '—'}</span>
      <strong>{actor || '—'} · {note || ''}</strong>
    </>
  );
}
