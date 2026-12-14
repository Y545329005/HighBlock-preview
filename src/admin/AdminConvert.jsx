import { useState } from 'react';
import { Check, Save, X } from 'lucide-react';
import {
  conversionOrders, conversionConfig, CONVERSION_STATUS,
  approveConversionOrder, rejectConversionOrder, updateConversionConfig,
} from '../mock/data';

// 数法转换后台（2026-12-10）
// 订单页与配置页同一页：运营处理的是「一笔待复核」，财务调的是「点差/手续费/限额」，都是低频动作。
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

const fmt = (v) => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 4 });

export default function AdminConvert({ admin }) {
  const [tick, setTick] = useState(0);
  const [tab, setTab] = useState('orders');
  const [rejectId, setRejectId] = useState('');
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

  const pending = conversionOrders.filter((o) => o.status === CONVERSION_STATUS.PENDING).length;

  const approve = (id) => {
    const res = approveConversionOrder(id, { operator });
    setMsg(res.ok ? '已通过并执行，余额与冻结已同步' : res.error);
    setTick((n) => n + 1);
  };

  const reject = () => {
    if (!rejectId) return;
    const res = rejectConversionOrder(rejectId, { operator, reason: rejectReason });
    setMsg(res.ok ? '已驳回，冻结已释放' : res.error);
    setRejectId('');
    setRejectReason('');
    setTick((n) => n + 1);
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

  const rows = conversionOrders.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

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
        <div className="admin-table admin-table--convert">
          <div className="admin-table-header">
            <span>单号</span><span>方向</span><span>金额</span><span>预计到账</span><span>收款</span><span>状态</span><span>操作</span>
          </div>
          {rows.length === 0 ? (
            <div className="admin-table-row"><span className="admin-table-empty">暂无数法转换订单</span></div>
          ) : rows.map((r) => {
            const meta = STATUS_META[r.status] || STATUS_META[CONVERSION_STATUS.PENDING];
            return (
              <div className="admin-table-row" key={r.id}>
                <span className="mono">{r.businessNo}</span>
                <span>{DIR_LABEL[r.direction]}</span>
                <span className="admin-num">{r.direction === 'crypto_to_fiat' ? `${fmt(r.amount)} ${r.asset}` : `${fmt(r.amount)} ${r.fiat}`}</span>
                <span className="admin-num">{r.direction === 'crypto_to_fiat' ? `${fmt(r.receive)} ${r.fiat}` : `${fmt(r.receive)} ${r.asset}`}</span>
                <span>{r.cardLabel || r.addressLabel || (r.direction === 'crypto_to_fiat' ? `平台钱包 · ${r.fiat}` : '—')}</span>
                <span><span className={`status-badge ${meta.cls}`}>{meta.label}</span></span>
                <span>
                  {r.status === CONVERSION_STATUS.PENDING ? (
                    <span style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-sm btn-primary" onClick={() => approve(r.id)}><Check size={13} /> 通过</button>
                      <button className="btn btn-sm btn-outline" onClick={() => { setRejectId(r.id); setRejectReason(''); }}><X size={13} /> 驳回</button>
                    </span>
                  ) : <span className="text-muted text-sm">—</span>}
                </span>
              </div>
            );
          })}
        </div>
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

      {rejectId ? (
        <div className="admin-form-section">
          <div className="admin-form-section-title">驳回转换</div>
          <div className="admin-form-section-body">
            <div className="form-group">
              <label className="form-label">原因（会通知客户）</label>
              <input className="form-input" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="例如：资金来源核验未通过" />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn btn-md btn-primary" onClick={reject}><X size={15} /> 确认驳回</button>
              <button className="btn btn-md btn-outline" onClick={() => setRejectId('')}>取消</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
