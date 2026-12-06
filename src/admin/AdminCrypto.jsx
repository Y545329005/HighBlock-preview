import { useEffect, useMemo, useRef, useState } from 'react';
import { X, Search, CheckCircle, XCircle, ShieldAlert, ArrowUpRight, RefreshCw } from 'lucide-react';
import {
  cryptoWithdrawals,
  cryptoDeposits,
  cryptoAddresses,
  cryptoChains,
  cryptoWithdrawStatusMeta,
  cryptoDepositStatusMeta,
  cryptoAddressStatusMeta,
  approveCryptoWithdrawal,
  rejectCryptoWithdrawal,
  advanceCryptoWithdrawal,
  reviewCryptoAddress,
  resolveCryptoDeposit,
  removeCryptoAddress,
  getInvestorUsers,
  formatCryptoQty,
} from '../mock/data';

/* ===== 数字资产后台（2026-12-06）=====
   前台 crypto 已开闸，但后台此前没有任何入口：提现单停在 pending_approval、
   地址停在 reviewing/whitelist_pending、异常充值没人处置——钱进得去出不来。
   三张任务队列按「球在谁手里」切，不按数据表切：
     提现审核（审批 / 人工执行 / 汇出确认）
     地址白名单（平台审核 → 托管白名单 → 24h 冷却）
     充值异常（未匹配 / 错币种 / 低于最小额）
   与前台同一套状态枚举（cryptoWithdrawStatusMeta 等），不在页面另写一份文案。 */

const TONE_CLS = {
  warn: 'admin-status-pending',
  info: 'admin-status-upcoming',
  ok: 'admin-status-approved',
  bad: 'admin-status-rejected',
  muted: 'admin-status-closed',
};

const TABS = [
  { key: 'withdraws', label: '提现审核' },
  { key: 'addresses', label: '地址白名单' },
  { key: 'deposits', label: '充值异常' },
];

const WD_FILTERS = [
  { key: 'pending', label: '待处理' },
  { key: 'all', label: '全部' },
  { key: 'done', label: '已结束' },
];

const ADDR_FILTERS = [
  { key: 'pending', label: '待审核' },
  { key: 'all', label: '全部' },
  { key: 'active', label: '已启用' },
  { key: 'done', label: '已结束' },
];

const DEP_FILTERS = [
  { key: 'pending', label: '待处理' },
  { key: 'all', label: '全部' },
  { key: 'done', label: '已处理' },
];

const WD_PENDING = ['pending_approval', 'manual_pending'];
const ADDR_PENDING = ['reviewing', 'whitelist_pending'];
const DEP_PENDING = ['unmatched', 'wrong_asset', 'under_min'];

function StatusBadge({ meta }) {
  if (!meta) return null;
  return <span className={`status-badge ${TONE_CLS[meta.tone] || 'admin-status-closed'}`}>{meta.label}</span>;
}

function ClientsMap() {
  // getInvestorUsers 合并了注册 / KYC / 报名等来源；此处只读姓名，不做二次派生
  const map = new Map();
  getInvestorUsers().forEach((u) => { if (u.userId) map.set(u.userId, u.name || u.userId); });
  return map;
}

export default function AdminCrypto({ admin }) {
  const [tab, setTab] = useState('withdraws');
  const [filter, setFilter] = useState('pending');
  const [keyword, setKeyword] = useState('');
  const [selected, setSelected] = useState(null);
  const [msg, setMsg] = useState('');
  const [reason, setReason] = useState('');
  const [tick, setTick] = useState(0);
  const drawerRef = useRef(null);

  const operator = admin?.name || '运营后台';
  const userNames = useMemo(ClientsMap, [tick]);

  const wdPending = cryptoWithdrawals.filter((w) => WD_PENDING.includes(w.status)).length;
  const addrPending = cryptoAddresses.filter((a) => ADDR_PENDING.includes(a.status)).length;
  const depPending = cryptoDeposits.filter((d) => DEP_PENDING.includes(d.status)).length;

  const refresh = () => setTick((t) => t + 1);

  useEffect(() => {
    setFilter('pending');
    setKeyword('');
    setSelected(null);
    setMsg('');
    setReason('');
  }, [tab]);

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setSelected(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected]);

  const kw = keyword.trim().toLowerCase();
  const match = (...fields) => !kw || fields.some((f) => String(f || '').toLowerCase().includes(kw));

  const withdrawals = cryptoWithdrawals
    .filter((w) => {
      if (filter === 'pending') return WD_PENDING.includes(w.status);
      if (filter === 'done') return !WD_PENDING.includes(w.status) && !['submitted', 'broadcasting'].includes(w.status);
      return true;
    })
    .filter((w) => match(w.businessNo, userNames.get(w.userId), w.asset, w.toAddress, w.status))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const addresses = cryptoAddresses
    .filter((a) => {
      if (filter === 'pending') return ADDR_PENDING.includes(a.status);
      if (filter === 'active') return a.status === 'active';
      if (filter === 'done') return ['rejected', 'disabled'].includes(a.status);
      return true;
    })
    .filter((a) => match(userNames.get(a.userId), a.address, a.label, a.chain, a.status))
    .sort((a, b) => String(b.addedAt || '').localeCompare(String(a.addedAt || '')));

  const deposits = cryptoDeposits
    .filter((d) => {
      if (filter === 'pending') return DEP_PENDING.includes(d.status);
      if (filter === 'done') return ['credited', 'reversed'].includes(d.status);
      return true;
    })
    .filter((d) => match(userNames.get(d.userId), d.asset, d.txHash, d.status))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const filters = tab === 'withdraws' ? WD_FILTERS : tab === 'addresses' ? ADDR_FILTERS : DEP_FILTERS;

  const openWithdraw = (row) => { setSelected({ kind: 'withdraw', row }); setMsg(''); setReason(''); };
  const openAddress = (row) => { setSelected({ kind: 'address', row }); setMsg(''); setReason(''); };
  const openDeposit = (row) => { setSelected({ kind: 'deposit', row }); setMsg(''); setReason(''); };

  const run = (fn, okText) => {
    const res = fn();
    if (res && res.ok === false) { setMsg(res.error || '操作失败'); return; }
    setMsg(okText);
    setReason('');
    refresh();
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>数字资产</h1>
        <span className="text-muted admin-header-summary">
          提现待处理 {wdPending} · 地址待审 {addrPending} · 充值异常 {depPending}
        </span>
      </div>

      <div className="admin-filter-row">
        {TABS.map((t) => {
          const n = t.key === 'withdraws' ? wdPending : t.key === 'addresses' ? addrPending : depPending;
          return (
            <button key={t.key} className={`admin-filter-btn ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              {t.label}{n > 0 ? ` (${n})` : ''}
            </button>
          );
        })}
      </div>

      <div className="admin-filter-row">
        {filters.map((f) => (
          <button key={f.key} className={`admin-filter-btn ${filter === f.key ? 'active' : ''}`} onClick={() => setFilter(f.key)}>
            {f.label}
          </button>
        ))}
        <input
          className="admin-search-input"
          placeholder="搜索单号 / 客户 / 地址 / 交易哈希"
          aria-label="搜索单号 / 客户 / 地址 / 交易哈希"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      {msg ? <p className="text-muted admin-header-summary" style={{ marginBottom: 8 }}>{msg}</p> : null}

      {tab === 'withdraws' && (
        <div className="admin-table admin-table--crypto-wd">
          <div className="admin-table-header">
            <span className="col-id">单号</span>
            <span className="col-name">客户</span>
            <span className="col-asset">资产 / 网络</span>
            <span className="col-amount">金额</span>
            <span className="col-status">状态</span>
            <span className="col-date">提交时间</span>
            <span className="col-actions">操作</span>
          </div>
          {withdrawals.map((w) => {
            const st = cryptoWithdrawStatusMeta[w.status];
            const pending = WD_PENDING.includes(w.status);
            return (
              <div
                key={w.id}
                className="admin-table-row"
                role="button"
                tabIndex={0}
                onClick={() => openWithdraw(w)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openWithdraw(w); } }}
              >
                <span className="col-id">{w.businessNo || w.id}</span>
                <span className="col-name">
                  <strong>{userNames.get(w.userId) || w.userId}</strong>
                  <span className="text-muted text-sm">{w.userId}</span>
                </span>
                <span className="col-asset">
                  {w.asset}
                  <span className="text-muted text-sm"> · {cryptoChains[w.chain]?.label || w.chain}</span>
                </span>
                <span className="col-amount">
                  {formatCryptoQty(w.asset, w.amount)}
                  <span className="text-muted text-sm"> 手续费 {formatCryptoQty(w.asset, w.fee)}</span>
                </span>
                <span className="col-status"><StatusBadge meta={st} /></span>
                <span className="col-date">{w.createdAt || '—'}</span>
                <span className="col-actions">
                  {pending ? (
                    <button
                      className="btn-icon"
                      title={w.status === 'pending_approval' ? '审批' : '推进托管'}
                      aria-label={w.status === 'pending_approval' ? '审批' : '推进托管'}
                      onClick={(e) => { e.stopPropagation(); openWithdraw(w); }}
                    >
                      {w.status === 'pending_approval' ? <CheckCircle size={15} /> : <ArrowUpRight size={15} />}
                    </button>
                  ) : (
                    <button
                      className="btn-icon"
                      title="查看"
                      aria-label="查看"
                      onClick={(e) => { e.stopPropagation(); openWithdraw(w); }}
                    >
                      <Search size={15} />
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          {withdrawals.length === 0 && (
            <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的提现单</span></div>
          )}
        </div>
      )}

      {tab === 'addresses' && (
        <div className="admin-table admin-table--crypto-addr">
          <div className="admin-table-header">
            <span className="col-name">客户</span>
            <span className="col-chain">网络</span>
            <span className="col-addr">地址</span>
            <span className="col-status">状态</span>
            <span className="col-date">提交时间</span>
            <span className="col-actions">操作</span>
          </div>
          {addresses.map((a) => {
            const st = cryptoAddressStatusMeta[a.status];
            const pending = ADDR_PENDING.includes(a.status);
            return (
              <div
                key={a.id}
                className="admin-table-row"
                role="button"
                tabIndex={0}
                onClick={() => openAddress(a)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAddress(a); } }}
              >
                <span className="col-name">
                  <strong>{userNames.get(a.userId) || a.userId}</strong>
                  <span className="text-muted text-sm">{a.label || '未命名地址'}</span>
                </span>
                <span className="col-chain">{cryptoChains[a.chain]?.label || a.chain}</span>
                <span className="col-addr" title={a.address}>{a.address || '—'}</span>
                <span className="col-status"><StatusBadge meta={st} /></span>
                <span className="col-date">{a.addedAt || '—'}</span>
                <span className="col-actions">
                  {pending ? (
                    <button className="btn-icon" title="审核" aria-label="审核" onClick={(e) => { e.stopPropagation(); openAddress(a); }}>
                      <ShieldAlert size={15} />
                    </button>
                  ) : (
                    <button className="btn-icon" title="查看" aria-label="查看" onClick={(e) => { e.stopPropagation(); openAddress(a); }}>
                      <Search size={15} />
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          {addresses.length === 0 && (
            <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的地址</span></div>
          )}
        </div>
      )}

      {tab === 'deposits' && (
        <div className="admin-table admin-table--crypto-dep">
          <div className="admin-table-header">
            <span className="col-name">客户</span>
            <span className="col-asset">资产 / 网络</span>
            <span className="col-amount">数量</span>
            <span className="col-status">状态</span>
            <span className="col-date">到账时间</span>
            <span className="col-actions">操作</span>
          </div>
          {deposits.map((d) => {
            const st = cryptoDepositStatusMeta[d.status];
            const pending = DEP_PENDING.includes(d.status);
            return (
              <div
                key={d.id}
                className="admin-table-row"
                role="button"
                tabIndex={0}
                onClick={() => openDeposit(d)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDeposit(d); } }}
              >
                <span className="col-name">
                  <strong>{userNames.get(d.userId) || d.userId}</strong>
                  <span className="text-muted text-sm">{d.txHash ? `${String(d.txHash).slice(0, 14)}…` : d.id}</span>
                </span>
                <span className="col-asset">
                  {d.asset}
                  <span className="text-muted text-sm"> · {cryptoChains[d.chain]?.label || d.chain}</span>
                </span>
                <span className="col-amount">{formatCryptoQty(d.asset, d.amount)}</span>
                <span className="col-status"><StatusBadge meta={st} /></span>
                <span className="col-date">{d.createdAt || '—'}</span>
                <span className="col-actions">
                  {pending ? (
                    <button className="btn-icon" title="处置" aria-label="处置" onClick={(e) => { e.stopPropagation(); openDeposit(d); }}>
                      <ShieldAlert size={15} />
                    </button>
                  ) : (
                    <button className="btn-icon" title="查看" aria-label="查看" onClick={(e) => { e.stopPropagation(); openDeposit(d); }}>
                      <Search size={15} />
                    </button>
                  )}
                </span>
              </div>
            );
          })}
          {deposits.length === 0 && (
            <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的充值记录</span></div>
          )}
        </div>
      )}

      {selected && (
        <div className="admin-drawer-mask" onClick={() => setSelected(null)}>
          <aside
            className="admin-drawer"
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="数字资产详情"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-drawer-head">
              <h3 className="admin-drawer-title">
                {selected.kind === 'withdraw' ? '提现审核' : selected.kind === 'address' ? '地址审核' : '充值处置'}
              </h3>
              <button className="btn-icon" title="关闭" aria-label="关闭" onClick={() => setSelected(null)}><X size={16} /></button>
            </div>
            <div className="admin-drawer-body">
              {selected.kind === 'withdraw' && (() => {
                const w = selected.row;
                const st = cryptoWithdrawStatusMeta[w.status];
                return (
                  <>
                    <div className="detail-stat-row">
                      <div className="detail-stat"><span className="detail-stat-label">客户</span><span className="detail-stat-value">{userNames.get(w.userId) || w.userId}</span></div>
                      <div className="detail-stat"><span className="detail-stat-label">状态</span><span className="detail-stat-value"><StatusBadge meta={st} /></span></div>
                    </div>
                    <div className="detail-stat-row">
                      <div className="detail-stat"><span className="detail-stat-label">提现数量</span><span className="detail-stat-value">{formatCryptoQty(w.asset, w.amount)} {w.asset}</span></div>
                      <div className="detail-stat"><span className="detail-stat-label">手续费</span><span className="detail-stat-value">{formatCryptoQty(w.asset, w.fee)} {w.asset}</span></div>
                    </div>
                    <div className="detail-stat-row">
                      <div className="detail-stat"><span className="detail-stat-label">到账数量</span><span className="detail-stat-value">{formatCryptoQty(w.asset, w.netAmount)} {w.asset}</span></div>
                      <div className="detail-stat"><span className="detail-stat-label">网络</span><span className="detail-stat-value">{cryptoChains[w.chain]?.label || w.chain}</span></div>
                    </div>
                    <p className="admin-form-hint">到账地址</p>
                    <p className="admin-mono-break">{w.toAddress}</p>
                    <p className="admin-form-hint">单号 {w.businessNo || w.id} · 提交 {w.createdAt || '—'}{w.approvedAt ? ` · 审批 ${w.approvedAt}` : ''}{w.txHash ? ` · txHash ${w.txHash}` : ''}</p>
                    {w.note ? <p className="admin-form-hint">备注：{w.note}</p> : null}
                    {w.status === 'pending_approval' && (
                      <div className="form-group">
                        <label className="form-label">驳回原因（驳回时必填）</label>
                        <input className="form-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：地址归属未核实" />
                      </div>
                    )}
                  </>
                );
              })()}

              {selected.kind === 'address' && (() => {
                const a = selected.row;
                const st = cryptoAddressStatusMeta[a.status];
                return (
                  <>
                    <div className="detail-stat-row">
                      <div className="detail-stat"><span className="detail-stat-label">客户</span><span className="detail-stat-value">{userNames.get(a.userId) || a.userId}</span></div>
                      <div className="detail-stat"><span className="detail-stat-label">状态</span><span className="detail-stat-value"><StatusBadge meta={st} /></span></div>
                    </div>
                    <div className="detail-stat-row">
                      <div className="detail-stat"><span className="detail-stat-label">网络</span><span className="detail-stat-value">{cryptoChains[a.chain]?.label || a.chain}</span></div>
                      <div className="detail-stat"><span className="detail-stat-label">验证方式</span><span className="detail-stat-value">{a.verifyMethod === 'signature' ? '签名验证' : '人工审核'}</span></div>
                    </div>
                    <p className="admin-form-hint">提现地址</p>
                    <p className="admin-mono-break">{a.address}</p>
                    <p className="admin-form-hint">标签 {a.label || '—'} · 提交 {a.addedAt || '—'}{a.activatesAt ? ` · 冷却至 ${a.activatesAt}` : ''}{a.whitelistId ? ` · 白名单 ${a.whitelistId}` : ''}</p>
                    {a.reason ? <p className="admin-form-hint">驳回原因：{a.reason}</p> : null}
                    {ADDR_PENDING.includes(a.status) && (
                      <div className="form-group">
                        <label className="form-label">驳回原因（驳回时必填）</label>
                        <input className="form-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：地址归属说明不完整" />
                      </div>
                    )}
                    {a.status === 'active' && (
                      <p className="admin-form-hint">停用只影响后续提现，已广播的链上交易不可撤回。</p>
                    )}
                  </>
                );
              })()}

              {selected.kind === 'deposit' && (() => {
                const d = selected.row;
                const st = cryptoDepositStatusMeta[d.status];
                return (
                  <>
                    <div className="detail-stat-row">
                      <div className="detail-stat"><span className="detail-stat-label">客户</span><span className="detail-stat-value">{userNames.get(d.userId) || d.userId}</span></div>
                      <div className="detail-stat"><span className="detail-stat-label">状态</span><span className="detail-stat-value"><StatusBadge meta={st} /></span></div>
                    </div>
                    <div className="detail-stat-row">
                      <div className="detail-stat"><span className="detail-stat-label">数量</span><span className="detail-stat-value">{formatCryptoQty(d.asset, d.amount)} {d.asset}</span></div>
                      <div className="detail-stat"><span className="detail-stat-label">网络</span><span className="detail-stat-value">{cryptoChains[d.chain]?.label || d.chain}</span></div>
                    </div>
                    <p className="admin-form-hint">交易哈希</p>
                    <p className="admin-mono-break">{d.txHash || '—'}</p>
                    <p className="admin-form-hint">来源地址 {d.fromAddress || '—'}</p>
                    <p className="admin-form-hint">到账 {d.createdAt || '—'}{d.confirmations != null ? ` · 确认 ${d.confirmations}/${d.required}` : ''}</p>
                    {d.reason ? <p className="admin-form-hint">原记录说明：{d.reason}</p> : null}
                    {d.handleNote ? <p className="admin-form-hint">处置备注：{d.handleNote}（{d.handledBy || '—'} · {d.handledAt || '—'}）</p> : null}
                    {DEP_PENDING.includes(d.status) && (
                      <div className="form-group">
                        <label className="form-label">处置说明（退回时必填）</label>
                        <input className="form-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例如：来源无法归属，已联系客户退回" />
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="admin-drawer-actions">
              {selected.kind === 'withdraw' && selected.row.status === 'pending_approval' && (
                <>
                  <button className="btn btn-md btn-secondary" onClick={() => {
                    if (!reason.trim()) { setMsg('驳回必须填写原因'); return; }
                    run(() => rejectCryptoWithdrawal(selected.row.id, reason.trim(), { operator }), '已驳回，冻结已释放');
                  }}><XCircle size={15} /> 驳回</button>
                  <button className="btn btn-md btn-primary" onClick={() => run(() => approveCryptoWithdrawal(selected.row.id, { operator }), '审批通过，已转托管执行')}>
                    <CheckCircle size={15} /> 通过审批
                  </button>
                </>
              )}
              {selected.kind === 'withdraw' && ['manual_pending', 'submitted', 'broadcasting', 'unknown'].includes(selected.row.status) && (
                <button className="btn btn-md btn-primary" onClick={() => run(() => advanceCryptoWithdrawal(selected.row.id), '状态已推进')}>
                  <RefreshCw size={15} /> 推进托管状态
                </button>
              )}
              {selected.kind === 'address' && ADDR_PENDING.includes(selected.row.status) && (
                <>
                  <button className="btn btn-md btn-secondary" onClick={() => {
                    if (!reason.trim()) { setMsg('驳回必须填写原因'); return; }
                    run(() => reviewCryptoAddress(selected.row.id, false, { reason: reason.trim(), operator }), '地址已驳回');
                  }}><XCircle size={15} /> 驳回</button>
                  <button className="btn btn-md btn-primary" onClick={() => run(() => reviewCryptoAddress(selected.row.id, true, { operator }), selected.row.status === 'reviewing' ? '已提交托管白名单' : '白名单已启用，进入 24 小时冷却')}>
                    <CheckCircle size={15} /> {selected.row.status === 'reviewing' ? '审核通过' : '白名单已获批'}
                  </button>
                </>
              )}
              {selected.kind === 'address' && selected.row.status === 'active' && (
                <button className="btn btn-md btn-secondary" onClick={() => run(() => removeCryptoAddress(selected.row.id), '地址已停用')}>
                  <XCircle size={15} /> 停用地址
                </button>
              )}
              {selected.kind === 'deposit' && DEP_PENDING.includes(selected.row.status) && (
                <>
                  <button className="btn btn-md btn-secondary" onClick={() => {
                    if (!reason.trim()) { setMsg('退回必须填写说明'); return; }
                    run(() => resolveCryptoDeposit(selected.row.id, 'return', { reason: reason.trim(), operator }), '已标记退回');
                  }}><XCircle size={15} /> 退回</button>
                  {selected.row.status === 'unmatched' && (
                    <button className="btn btn-md btn-primary" onClick={() => run(() => resolveCryptoDeposit(selected.row.id, 'credit', { reason: reason.trim(), operator }), '已人工入账（24 小时后可提）')}>
                      <CheckCircle size={15} /> 人工入账
                    </button>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
