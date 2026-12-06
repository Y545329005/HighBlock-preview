import { useState, useEffect } from 'react';
import { Eye, X, Search, ShieldCheck, Ban, CheckCircle, Users, UserCheck, Wallet, ChevronRight } from 'lucide-react';
import {
  getInvestorUsers, assignAccountManager, toggleUserDisabled,
  accountManagers, kycSubmissions, testAccounts, subscriptions, eventRegistrationsList,
  exitEvents, depositRequests, withdrawRequests, holdings, notifications, currentUser,
  bankCards, KYC_STATUS, PI_STATUS, maskName, formatCurrency, riskAssessments,
  projects, upsertProjectHolding, getAgreementById,
  cryptoPortfolioOf, cryptoAddresses, agreementRecords,
} from '../mock/data';
import { useDrawerFocus } from './useDrawerFocus';
import AdminBankCards from './AdminBankCards';

// 用户管理（2026-08-13 · 后台 P0）：投资人账户统一视图（账户全貌视角）
// 与现有模块分工：用户管理 = 账户视图（人的全生命周期）；KYC 审核 = 认证动作；
// 报名管理 = 获客视图（客户线索）；问卷记录 = 项目视图。四者互补不重叠。

const kycMeta = {
  [KYC_STATUS.APPROVED]: { label: '已通过', cls: 'admin-status-approved' },
  [KYC_STATUS.PENDING_REVIEW]: { label: '待审核', cls: 'admin-status-pending' },
  [KYC_STATUS.REQUIRES_ACTION]: { label: '需补件', cls: 'admin-status-requires' },
  [KYC_STATUS.REJECTED]: { label: '已拒绝', cls: 'admin-status-rejected' },
  [KYC_STATUS.NOT_STARTED]: { label: '未开始', cls: 'admin-status-unallocated' },
  [KYC_STATUS.IN_PROGRESS]: { label: '进行中', cls: 'admin-status-unallocated' },
  [KYC_STATUS.EXPIRED]: { label: '已过期', cls: 'admin-status-unallocated' },
};

const piMeta = {
  [PI_STATUS.APPROVED]: { label: '已认证', cls: 'admin-status-approved' },
  [PI_STATUS.PENDING_REVIEW]: { label: '待审核', cls: 'admin-status-pending' },
  [PI_STATUS.REJECTED]: { label: '已拒绝', cls: 'admin-status-rejected' },
  [PI_STATUS.EXPIRED]: { label: '已过期', cls: 'admin-status-requires' },
  [PI_STATUS.NOT_SUBMITTED]: { label: '未申报', cls: 'admin-status-unallocated' },
};

// 状态筛选（同一实体状态过滤，与 Projects/Events/KYC filter-row 一致；默认全部 = 账户浏览心智）
const FILTERS = [
  { key: 'all', label: '全部' },
  { key: 'approved', label: 'KYC 已通过' },
  { key: 'pending', label: '待审核' },
  { key: 'unauth', label: '未认证' },
  { key: 'rejected', label: '已拒绝' },
  { key: 'disabled', label: '已禁用' },
];

const PAGE_SIZE = 8;

// 协议签署留痕（2026-12-06）：注册 / 开户 / 银行卡 / PI / 数字资产 / 自动扫入六类都有记录，
// 此前后台只显示后两类，合规按客户查签署原件只能翻审计日志。类型是「应有同意面」的清单：
// 没有记录的显示未签署，回答的是「这个客户的同意面完整吗」。
const AGREEMENT_TYPES = [
  { type: 'register', label: '用户协议（注册）' },
  { type: 'onboarding', label: '开户协议三件套' },
  { type: 'bank-card', label: '银行卡服务协议' },
  { type: 'pi', label: '专业投资者声明' },
  { type: 'digital-asset', label: '数字资产服务' },
  { type: 'mmf-sweep', label: '闲置资金自动扫入授权' },
];

export default function AdminUsers({ navigate, detailId, admin }) {
  const [users, setUsers] = useState(() => getInvestorUsers());
  const [filter, setFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  // 抽屉操作区
  const [mgrSelect, setMgrSelect] = useState('');
  const [mgrSaved, setMgrSaved] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  // 抽屉内 tabs（2026-08-14 用户管理：档案分 tab 免长滚动；操作区作为第 4 个 tab 与档案同级）
  const [tab, setTab] = useState('profile'); // profile 资料 | assets 资产 | records 记录 | actions 操作
  const [holdForm, setHoldForm] = useState(null);
  const [holdMsg, setHoldMsg] = useState('');

  const refresh = () => setUsers([...getInvestorUsers()]);

  // 详情 URL 化（D1）：selected 由 URL param2 驱动，刷新/分享保留；抽屉打开态 = selected 存在
  const selected = detailId || null;
  const sel = selected ? users.find(u => u.userId === selected) : null;
  const drawerOpen = !!selected;
  const goList = () => { if (navigate) navigate('#admin/users'); };

  // 过滤器计数（按 f.key 独立匹配，非当前 filter）
  const matchFilterByKey = (u, key) => {
    switch (key) {
      case 'approved': return u.kycStatus === KYC_STATUS.APPROVED;
      case 'pending': return u.kycStatus === KYC_STATUS.PENDING_REVIEW;
      case 'unauth': return !u.kycStatus || u.kycStatus === KYC_STATUS.NOT_STARTED || u.kycStatus === KYC_STATUS.IN_PROGRESS;
      case 'rejected': return u.kycStatus === KYC_STATUS.REJECTED;
      case 'disabled': return u.disabled;
      default: return true;
    }
  };
  const matchFilter = (u) => matchFilterByKey(u, filter);
  const filterCounts = FILTERS.reduce((acc, f) => {
    acc[f.key] = users.filter(u => matchFilterByKey(u, f.key)).length;
    return acc;
  }, {});

  // 跨状态搜索（姓名/邮箱/investorNo 原文匹配，脱敏不影响搜索）
  const kw = keyword.trim().toLowerCase();
  const isSearching = kw.length > 0;
  const matches = (u) =>
    (u.name || '').toLowerCase().includes(kw)
    || (u.email || '').toLowerCase().includes(kw)
    || (u.investorNo || '').toLowerCase().includes(kw);
  const filtered = isSearching ? users.filter(matches) : users.filter(matchFilter);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const switchFilter = (key) => { setFilter(key); setPage(1); };
  const onSearchChange = (v) => { setKeyword(v); setPage(1); };

  // 统一抽屉行为：滚动锁定（Esc / Tab 圈闭 / 焦点还原由 useDrawerFocus 接管）
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen]);

  // 关闭抽屉（2026-08-27 修复：定义移到 useDrawerFocus 之前，原 109 行引用时处于 TDZ 导致
  // ReferenceError: Cannot access 'closeDrawer' before initialization）
  const closeDrawer = () => { setMgrSelect(''); setMgrSaved(false); setConfirmDisable(false); goList(); };

  const drawerRef = useDrawerFocus(drawerOpen, closeDrawer);

  // B-1 修复：切换用户（页面内 hash 导航不经 closeDrawer）时重置操作区状态，防 mgrSelect 残留
  useEffect(() => {
    setMgrSelect('');
    setMgrSaved(false);
    setConfirmDisable(false);
    setTab('profile');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  // 抽屉数据：KYC 档案（kycSubmissions 优先，testAccounts 兜底）+ 业务记录
  const selProfile = sel ? (() => {
    const k = kycSubmissions.find(x => x.userId === sel.userId);
    if (k && k.profile) return k.profile;
    const a = Object.values(testAccounts).find(x => x.id === sel.userId);
    return a?.kyc_profile || null;
  })() : null;
  const selSubs = sel ? subscriptions.filter(s => s.userId === sel.userId) : [];
  const selRegs = sel ? eventRegistrationsList.filter(r => r.userId === sel.userId) : [];

  // I-2 资金操作（退出分配事件 + 入金/提现按 userId 合并，最新在前）
  const selFunds = sel ? [
    // 退出分配事件（SPV 级无 userId，mock 单客户视角全量展示，2026-08-21 重构）
    ...exitEvents.map(ev => ({ ...ev, kind: 'exit' })),
    ...depositRequests.filter(r => r.userId === sel.userId).map(r => ({ ...r, kind: 'deposit' })),
    ...withdrawRequests.filter(r => r.userId === sel.userId).map(r => ({ ...r, kind: 'withdraw' })),
  ].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')) : [];

  // I-4 KYC 提交/最近审核时间（kycSubmissions 完整档案）
  const selKyc = sel ? kycSubmissions.find(x => x.userId === sel.userId) : null;
  const kycSubmittedAt = selKyc?.submittedAt || null;
  const kycHandledAt = (() => {
    const acted = [...(selKyc?.history || [])].reverse().find(x => x.action !== 'submitted');
    return acted ? acted.at : null;
  })();

  const fundLabel = (f) => {
    if (f.kind === 'exit') return `退出分配 ${f.projectName || ''}`;
    if (f.kind === 'deposit') return `入金 HK$ ${formatCurrency(f.amount)}`;
    return `提现 HK$ ${formatCurrency(f.amount)}`;
  };
  const fundStatus = (f) => {
    if (f.kind === 'exit') {
      // 退出分配状态机：announced/paying/completed（2026-08-21 重构）
      if (f.status === 'announced') return { text: '待确认', cls: 'admin-status-pending' };
      if (f.status === 'paying') return { text: '打款中', cls: 'admin-status-pending' };
      return { text: '已到账', cls: 'admin-status-approved' };
    }
    if (f.status === 'rejected') return { text: '已拒绝', cls: 'admin-status-rejected' };
    if (f.status === 'approved') {
      const t = f.kind === 'deposit' ? '已到账' : '已打款';
      return { text: t, cls: 'admin-status-approved' };
    }
    return { text: '待审核', cls: 'admin-status-pending' };
  };
  const fundMeta = (f) => {
    const parts = [f.createdAt];
    if (f.kind === 'exit' && f.netAmount != null) parts.push(`净回款 HK$ ${formatCurrency(f.netAmount)}`);
    else if (f.amount != null && f.kind !== 'exit') parts.push(`HK$ ${formatCurrency(f.amount)}`);
    if (f.handledBy) parts.push(f.handledBy);
    return parts.join(' · ');
  };

  // P-3 持仓明细（2026-12-03：holdings 已带 userId，按选中的投资人过滤）
  const selHeld = sel ? holdings.filter(h => h.userId === sel.userId) : [];
  // 风险测评（2026-12-03）：后台只读展示；正式档位以 P0-2 为准
  const selRisk = sel ? riskAssessments.find((r) => r.userId === sel.userId) : null;
  // 客户 360（2026-12-06）：数字资产与两类授权此前在后台完全看不到——
  // 客服无法解释「为什么多了一笔货基」「这个地址为什么不能提现」。
  const selCrypto = sel ? cryptoPortfolioOf(sel.userId) : null;
  const selCryptoAddrs = sel ? cryptoAddresses.filter((a) => a.userId === sel.userId) : [];
  // 协议签署（2026-12-06）：全部类型进「协议」签；这里只保留派生数据，不在资料签重复展示。
  const selAgreements = sel ? agreementRecords.filter((a) => a.userId === sel.userId) : [];
  const latestAgreementOf = (type) => selAgreements
    .filter((a) => a.type === type)
    .sort((a, b) => String(b.signedAt || '').localeCompare(String(a.signedAt || '')))[0] || null;

  const openHoldingForm = (h) => {
    setHoldMsg('');
    setHoldForm(h ? {
      projectId: h.projectId,
      shares: String(h.shares),
      costBasis: String(h.costBasis),
      currentValue: String(h.currentValue),
      lastUpdated: h.lastUpdated || new Date().toISOString().slice(0, 10),
      dividendReceived: String(h.dividendReceived || 0),
    } : {
      projectId: selHeld[0]?.projectId || '',
      shares: '',
      costBasis: '',
      currentValue: '',
      lastUpdated: new Date().toISOString().slice(0, 10),
      dividendReceived: '0',
    });
  };

  const setHoldField = (key, value) => setHoldForm((f) => ({ ...f, [key]: value }));

  const saveHolding = () => {
    if (!sel || !holdForm) return;
    const res = upsertProjectHolding({ ...holdForm, userId: sel.userId }, admin?.name || '运营');
    if (!res.ok) { setHoldMsg(res.error); return; }
    setHoldMsg('已保存，客户端投资页会回显这条持仓');
    setHoldForm(null);
    refresh();
  };
  // P-4 通知触达历史（mock：全员 + 发给当前用户的定向通知；接后端按 userId 过滤收件箱）
  const selNotif = sel && sel.userId === currentUser.id ? notifications.filter(n => !n.toUserId || n.toUserId === currentUser.id) : [];
  // 2026-08-15 银行卡（mock：bankCards 加 userId，按 sel.userId 过滤；u1 有 2 张卡）
  const selBankCards = sel ? bankCards.filter(c => c.userId === sel.userId) : [];
  // P-5 联系方式可点击（tel 去空格横线）

  const handleAssign = () => {
    if (!sel || !mgrSelect) return;
    assignAccountManager(sel.userId, mgrSelect, admin?.name || '系统');
    setMgrSaved(true);
    refresh();
  };
  const handleToggleDisable = () => {
    if (!sel) return;
    toggleUserDisabled(sel.userId, admin?.name || '系统');
    setConfirmDisable(false);
    refresh();
  };

  const approvedCount = users.filter(u => u.kycStatus === KYC_STATUS.APPROVED).length;
  const disabledCount = users.filter(u => u.disabled).length;

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>用户管理</h1>
        <span className="admin-header-summary">共 {users.length} 个投资人 · 已认证 {approvedCount} · 已禁用 {disabledCount}</span>
      </div>

      {/* 视图控制行：左状态筛选 + 右搜索（账户浏览/检索，对齐 KYC） */}
      <div className="admin-view-row">
        <div className="admin-filter-row">
          {FILTERS.map(f => (
            <button
              key={f.key}
              className={`admin-filter-btn ${filter === f.key && !isSearching ? 'active' : ''}`}
              onClick={() => switchFilter(f.key)}
            >
              {f.label} {filterCounts[f.key]}
            </button>
          ))}
        </div>
        <div className="admin-search-wrap">
          <Search size={16} className="admin-search-icon" />
          <input
            className="admin-search-input"
            aria-label="搜索姓名 / 邮箱 / 编号"
            placeholder="搜索姓名 / 邮箱 / 编号"
            value={keyword}
            onChange={e => onSearchChange(e.target.value)}
          />
          {keyword && (
            <button className="btn-icon" title="清除" onClick={() => onSearchChange('')}><X size={16} /></button>
          )}
        </div>
      </div>

      {/* 全宽列表（行点击 → 弹抽屉账户全貌；列表脱敏 PDPO，抽屉授权全量） */}
      <div className="admin-table admin-table--users">
        <div className="admin-table-header">
          <span className="col-name">投资人</span>
          <span className="col-kyc">KYC 状态</span>
          <span className="col-pi">PI 认证</span>
          <span className="col-mgr">专属客户经理</span>
          <span className="col-biz">业务</span>
          <span className="col-state">账户</span>
          <span className="col-actions">操作</span>
        </div>
        {pageRows.map(u => {
          const km = kycMeta[u.kycStatus] || kycMeta[KYC_STATUS.NOT_STARTED];
          const pm = piMeta[u.piStatus] || piMeta[PI_STATUS.NOT_SUBMITTED];
          return (
            <div
              key={u.userId}
              className={`admin-table-row${u.disabled ? ' admin-user-disabled-row' : ''}`}
              onClick={() => { navigate(`#admin/users/${u.userId}`); }}
              role="button"
              tabIndex={0}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`#admin/users/${u.userId}`); } }}
            >
              <span className="col-name">
                <strong>{maskName(u.name)}</strong>
                <span className="col-name-sub">{u.investorNo}</span>
              </span>
              <span className="col-kyc">
                <span className={`status-badge ${km.cls}`}>{km.label}</span>
              </span>
              <span className="col-pi">
                <span className={`status-badge ${pm.cls}`}>{pm.label}</span>
              </span>
              <span className="col-mgr">{u.managerName}</span>
              <span className="col-biz">报名 {u.regCount} · 问卷 {u.subCount}</span>
              <span className="col-state">
                <span className={u.disabled ? 'text-danger' : 'text-muted'}>{u.disabled ? '已禁用' : '正常'}</span>
              </span>
              <span className="col-actions">
                <button
                  className="btn-icon"
                  title="查看账户详情"
                  onClick={(e) => { e.stopPropagation(); navigate(`#admin/users/${u.userId}`); }}
                >
                  <Eye size={16} />
                </button>
              </span>
            </div>
          );
        })}
        {pageRows.length === 0 && (
          <div className="admin-table-row">
            <span className="admin-table-empty">{isSearching ? '未找到匹配用户' : '暂无符合条件的用户'}</span>
          </div>
        )}
      </div>

      {/* 分页（每页一屏） */}
      {filtered.length > 0 && (
        <div className="admin-pagination">
          <button className="admin-page-btn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>‹ 上一页</button>
          <span className="admin-page-info">第 {safePage}/{totalPages} 页 · 共 {filtered.length} 个投资人</span>
          <button className="admin-page-btn" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)}>下一页 ›</button>
        </div>
      )}

      {/* 统一右侧抽屉：账户全貌（授权查看全量 + 账户操作） */}
      {drawerOpen && <div className="admin-drawer-mask" onClick={closeDrawer} />}
      {drawerOpen && sel && (
        <div className="admin-drawer admin-drawer--user" ref={drawerRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`账户 ${maskName(sel.name)}`}>
          <div className="admin-drawer-head">
            <h3 className="admin-drawer-title">
              <Users size={15} /> {sel.name} <span className="text-muted">· {sel.investorNo}</span>
            </h3>
            <button className="btn-icon" title="关闭" onClick={closeDrawer}><X size={18} /></button>
          </div>
          {/* 抽屉内 tabs（2026-08-14 用户管理：档案分 tab 免长滚动；操作区作为第 4 个 tab 与档案同级） */}
          <div className="admin-tabs admin-drawer-tabs">
            <button className={`admin-tab ${tab === 'profile' ? 'active' : ''}`} onClick={() => setTab('profile')}>资料</button>
            <button className={`admin-tab ${tab === 'assets' ? 'active' : ''}`} onClick={() => setTab('assets')}>资产</button>
            <button className={`admin-tab ${tab === 'records' ? 'active' : ''}`} onClick={() => setTab('records')}>记录</button>
            <button className={`admin-tab ${tab === 'agreements' ? 'active' : ''}`} onClick={() => setTab('agreements')}>协议</button>
            <button className={`admin-tab ${tab === 'actions' ? 'active' : ''}`} onClick={() => setTab('actions')}>操作</button>
          </div>
          <div className="admin-drawer-body">
            {tab === 'profile' && (
            <>
            {/* 账户信息卡（I-5 2 列网格） */}
            <div className="card kyc-review-block">
              <h4 className="card-title"><UserCheck size={14} /> 账户信息</h4>
              <div className="admin-user-info-grid">
                <div className="admin-user-info-item"><span>姓名</span><strong>{sel.name}</strong></div>
                <div className="admin-user-info-item"><span>英文名</span><strong>{selProfile?.fullNameEn || '—'}</strong></div>
                <div className="admin-user-info-item"><span>性别</span><strong>{selProfile?.gender === 'M' ? '男' : selProfile?.gender === 'F' ? '女' : '—'}</strong></div>
                <div className="admin-user-info-item"><span>出生日期</span><strong>{selProfile?.birthDate || '—'}</strong></div>
                <div className="admin-user-info-item"><span>国籍</span><strong>{selProfile?.nationality || '—'}</strong></div>
                <div className="admin-user-info-item"><span>邮箱</span>{sel.email ? <strong><a className="admin-user-link admin-user-info-ellipsis" href={`mailto:${sel.email}`} title="发送邮件">{sel.email}</a></strong> : <strong>—</strong>}</div>
                <div className="admin-user-info-item"><span>注册时间</span><strong>{sel.registeredAt || '—'}</strong></div>
                <div className="admin-user-info-item"><span>账户状态</span><strong className={sel.disabled ? 'text-danger' : ''}>{sel.disabled ? '已禁用（风控冻结）' : '正常'}</strong></div>
                <div className="admin-user-info-item"><span>风险测评</span><strong>{selRisk ? `${selRisk.label}（${selRisk.score} 分）` : '未测评'}</strong></div>
              </div>
            </div>

            {/* 2026-08-15 银行卡卡（mock 单用户场景下展示 u1 的 2 张；其他用户空态）
               2026-08-16 重设计：分行布局（银行分行 / maskedNo · 币种），币种改中性色 */}
            <AdminBankCards cards={selBankCards} admin={admin} variant="list" onManage={() => setTab('actions')} />

            {/* 认证卡（2026-08-14：去胶囊改主色 600 文字 + 2026-08-15 3 字段双排，KYC/PI 同行 + PI 有效期独行） */}
            <div className="card kyc-review-block admin-kyc-review-tight">
              <h4 className="card-title"><ShieldCheck size={14} /> 认证状态</h4>
              <div className="kyc-review-double-row">
                <div className="kyc-review-row">
                  <span>KYC 认证</span>
                  <strong className="admin-status-text">
                    {(kycMeta[sel.kycStatus] || kycMeta[KYC_STATUS.NOT_STARTED]).label}
                  </strong>
                </div>
                <div className="kyc-review-row">
                  <span>PI 专业投资者</span>
                  <strong className="admin-status-text">
                    {(piMeta[sel.piStatus] || piMeta[PI_STATUS.NOT_SUBMITTED]).label}
                  </strong>
                </div>
              </div>
              <div className="kyc-review-row"><span>PI 有效期</span><strong>{sel.piExpiry || '—'}</strong></div>
              {(kycSubmittedAt || kycHandledAt) && (
                <div className="kyc-review-row">
                  <span>{kycSubmittedAt ? `提交于 ${kycSubmittedAt}` : '—'}</span>
                  <strong>{kycHandledAt ? `最近审核 ${kycHandledAt}` : '—'}</strong>
                </div>
              )}
              {sel.rejectReason && (
                <div className="kyc-review-reject">最近拒绝原因：{sel.rejectReason}</div>
              )}
            </div>

            {/* 数字资产与授权（2026-12-06）：只读事实，不在这里开户或审批——审批在「数字资产」页 */}
            <div className="card kyc-review-block">
              <h4 className="card-title"><Wallet size={14} /> 数字资产与授权</h4>
              <div className="kyc-review-row">
                <span>数字资产</span>
                <strong>{selCrypto && selCrypto.rows.length ? `HK$ ${formatCurrency(selCrypto.totalHKD)} · ${selCrypto.rows.length} 种` : '未持有 / 未开通'}</strong>
              </div>
              {selCrypto && selCrypto.rows.length ? (
                <div className="kyc-review-row">
                  <span>币种</span>
                  <strong>{selCrypto.rows.map((r) => r.code).join(' · ')}</strong>
                </div>
              ) : null}
              <div className="kyc-review-row">
                <span>提现地址</span>
                <strong>{selCryptoAddrs.length ? `${selCryptoAddrs.filter((a) => a.status === 'active').length} 个可用 / 共 ${selCryptoAddrs.length} 个` : '未添加'}</strong>
              </div>
            </div>
            </>
            )}
            {/* Tab2 资产：资产与持仓 */}
            {tab === 'assets' && (
            <>
            {/* 资产卡（P-1 纯净：只放钱——可用/冻结/持仓；申购汇总已移入申购记录卡） */}
            <div className="card kyc-review-block">
              <h4 className="card-title"><Wallet size={14} /> 资产与持仓</h4>
              {sel.account && (sel.account.hkd > 0 || sel.account.frozen > 0) && (
                <>
                  <div className="kyc-review-row"><span>可用资金</span><strong>HK$ {formatCurrency(sel.account.hkd)}</strong></div>
                  <div className="kyc-review-row"><span>冻结资金</span><strong>HK$ {formatCurrency(sel.account.frozen)}</strong></div>
                </>
              )}
              {selHeld.length > 0 ? (
                <>
                  <div className="kyc-review-row"><span>持仓</span><strong>{selHeld.length} 项</strong></div>
                  {selHeld.map(h => (
                    <div className="admin-user-hold-row" key={h.id}>
                      <div className="admin-user-hold-head">
                        <strong>{h.projectName}</strong>
                        <span className="admin-user-hold-value">HK$ {formatCurrency(h.currentValue)}</span>
                      </div>
                      <div className="admin-user-hold-meta">
                        {h.shares} 份 · 成本 HK$ {formatCurrency(h.costBasis)} · 估值变动 +{h.return}%
                        <button className="btn btn-sm btn-outline" style={{ marginLeft: 'var(--space-2)' }} onClick={() => openHoldingForm(h)}>编辑</button>
                      </div>
                    </div>
                  ))}
                </>
              ) : (
                <div className="kyc-review-row"><span>持仓</span><strong>0 项</strong></div>
              )}
            </div>

            {/* 项目持仓录入（2026-12-04）：此前只有只读回显，运营无法登记/更新。
                同一用户 + 同一项目 = 一条持仓，保存即覆盖。 */}
            <div className="card kyc-review-block">
              <div className="card-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>项目持仓录入</span>
                <button className="btn btn-sm btn-outline" onClick={() => openHoldingForm(null)}>新增 / 更新</button>
              </div>
              {holdMsg ? <p className="admin-form-hint">{holdMsg}</p> : null}
              {holdForm ? (
                <div className="admin-hold-form">
                  <div className="form-group">
                    <label className="form-label">项目</label>
                    <select className="form-input" value={holdForm.projectId} onChange={(e) => setHoldField('projectId', e.target.value)}>
                      <option value="">选择项目</option>
                      {projects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                    </select>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">份额</label>
                      <input className="form-input" type="number" value={holdForm.shares} onChange={(e) => setHoldField('shares', e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">成本（HKD）</label>
                      <input className="form-input" type="number" value={holdForm.costBasis} onChange={(e) => setHoldField('costBasis', e.target.value)} />
                    </div>
                  </div>
                  <div className="form-row">
                    <div className="form-group">
                      <label className="form-label">当前市值（HKD）</label>
                      <input className="form-input" type="number" value={holdForm.currentValue} onChange={(e) => setHoldField('currentValue', e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">估值日</label>
                      <input className="form-input" type="date" value={holdForm.lastUpdated} onChange={(e) => setHoldField('lastUpdated', e.target.value)} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">累计分红（HKD）</label>
                    <input className="form-input" type="number" value={holdForm.dividendReceived} onChange={(e) => setHoldField('dividendReceived', e.target.value)} />
                  </div>
                  <div className="form-row" style={{ justifyContent: 'flex-end' }}>
                    <button className="btn btn-md btn-secondary" onClick={() => setHoldForm(null)}>取消</button>
                    <button className="btn btn-md btn-primary" onClick={saveHolding}>保存</button>
                  </div>
                </div>
              ) : (
                <p className="admin-form-hint">持仓为存量录入（含历史线下认购）；选择项目并填写份额、成本与市值，保存后在客户端财富页回显。</p>
              )}
            </div>
            </>
            )}
            {/* Tab3 记录（2026-08-16 改名：往来 → 记录）：资金操作 + 申购 + 报名 */}
            {tab === 'records' && (
            <>
            {/* I-2 资金操作记录（退出/出入金申请，pending 橙突出） */}
            <div className="card kyc-review-block">
              <h4 className="card-title"><Wallet size={14} /> 资金操作（{selFunds.length}）</h4>
              {selFunds.length > 0 ? selFunds.map(f => {
                const fs = fundStatus(f);
                return (
                  <div className="admin-user-rec" key={f.id}>
                    <div className="admin-user-rec-head">
                      <strong>{fundLabel(f)}</strong>
                      <span className={`status-badge ${fs.cls}`}>{fs.text}</span>
                    </div>
                    <div className="admin-user-rec-meta">{fundMeta(f)}</div>
                  </div>
                );
              }) : <div className="text-muted text-sm">暂无资金操作</div>}
            </div>

            {/* 业务记录：申购明细（2026-08-15：纯展示，去跳转 + 去 chevron；档案 = 看，业务处理去独立菜单） */}
            <div className="card kyc-review-block">
              <h4 className="card-title">问卷记录（{selSubs.length}）{selSubs.length > 0 && <span className="card-title-sub">累计 HK$ {formatCurrency(sel.subTotal)}</span>}</h4>
              {selSubs.length > 0 ? selSubs.map(s => (
                <div className="admin-user-rec" key={s.id}>
                  <div className="admin-user-rec-head">
                    <strong>{s.projectName}</strong>
                    <span className={`status-badge admin-status-${s.status}`}>{s.status === 'submitted' ? '文件已提交' : s.status === 'allocated' ? '已完成' : s.status === 'signed' ? '已完成' : '暂无需推进'}</span>
                  </div>
                  <div className="admin-user-rec-meta">HK$ {formatCurrency(s.amount || 0)} · {s.createdAt}</div>
                </div>
              )) : <div className="text-muted text-sm">暂无问卷记录</div>}
            </div>

            {/* 业务记录：报名明细（2026-08-15：纯展示，去跳转 + 去 chevron） */}
            <div className="card kyc-review-block">
              <h4 className="card-title">报名记录（{selRegs.length}）</h4>
              {selRegs.length > 0 ? selRegs.map(r => (
                <div className="admin-user-rec" key={r.id}>
                  <div className="admin-user-rec-head">
                    <strong>{r.eventName}</strong>
                    <span className={`status-badge ${r.status === 'checked-in' ? 'admin-status-approved' : 'admin-status-pending'}`}>
                      {r.status === 'checked-in' ? '已签到' : '已报名'}
                    </span>
                  </div>
                  <div className="admin-user-rec-meta">{r.registeredAt}{r.accompanying ? ` · 陪同 ${r.accompanying} 人` : ''}</div>
                </div>
              )) : <div className="text-muted text-sm">暂无报名记录</div>}
            </div>

            {/* 2026-08-15 去通知触达卡：未来推送多易信息爆炸，全量查看走 AdminNotifications 菜单 */}
            </>
            )}
            {/* Tab 协议（2026-12-06）：六类应有同意一屏看全，未签也列出来——
                合规按客户查「签过哪些、版本对不对」时，不需要再去翻审计日志。 */}
            {tab === 'agreements' && (
              <div className="card kyc-review-block">
                <h4 className="card-title"><ShieldCheck size={14} /> 协议签署留痕</h4>
                <p className="admin-form-hint">
                  按类型取最近一次签署；版本与时间来自 agreementRecords，签署动作同时写审计日志。
                  项目认购的手绘签名留痕在「项目认购」模块，不在此重复。
                </p>
                {AGREEMENT_TYPES.map(({ type, label }) => {
                  const rec = latestAgreementOf(type);
                  const count = selAgreements.filter((a) => a.type === type).length;
                  const files = rec
                    ? rec.agreementIds.map((id) => getAgreementById(id)?.title?.['zh-CN'] || id).join(' · ')
                    : '';
                  return (
                    <div className="admin-agreement-row" key={type}>
                      <div className="admin-agreement-main">
                        <strong>{label}</strong>
                        <span className="text-muted text-sm">{rec ? files : '—'}</span>
                      </div>
                      <div className="admin-agreement-meta">
                        {rec ? (
                          <>
                            <span>{rec.versions.join(' / ') || '—'}</span>
                            <span className="text-muted text-sm">{rec.signedAt || '—'}{count > 1 ? ` · 共 ${count} 次` : ''}</span>
                          </>
                        ) : (
                          <span className="status-badge admin-status-closed">未签署</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {/* Tab4 操作：账户级操作（顾问分配 + 风控禁用）—— 2026-08-14 操作区从底部折叠改为 tab 化
               2026-08-15 重设计：浅橙背景操作区 + 顶部「操作区」提示，与上方资料卡群视觉区分 */}
            {tab === 'actions' && (
              <>
                {/* 2026-11-09 排版重做：去掉橙底双层容器，改为与抽屉其他 tab 一致的卡片组；
                    每张卡片一个职责，动作行内右对齐 */}
                <div className="card kyc-review-block">
                  <h4 className="card-title"><UserCheck size={14} /> 专属客户经理</h4>
                  <div className="admin-action-inline">
                    <select
                      className="form-input admin-action-select"
                      aria-label="归属客户经理"
                      value={mgrSelect || sel.managerId || ''}
                      onChange={e => { setMgrSelect(e.target.value); setMgrSaved(false); }}
                    >
                      <option value="">未分配</option>
                      {accountManagers.map(m => <option key={m.id} value={m.id}>{m.name}（{m.role}）</option>)}
                    </select>
                    <button className="btn btn-sm btn-primary" onClick={handleAssign}>保存分配</button>
                  </div>
                  <p className="admin-action-hint">
                    报名与问卷记录自动跟随归属客户经理{mgrSaved ? <span className="form-success admin-action-saved"> · 已更新</span> : null}
                  </p>
                </div>

                <div className="card kyc-review-block">
                  <h4 className="card-title"><ShieldCheck size={14} /> 账户状态</h4>
                  {confirmDisable ? (
                    <div className="admin-action-confirm">
                      <p className="text-muted text-sm">
                        {sel.disabled
                          ? `确认恢复启用「${sel.name}」的账户？恢复后可正常登录与操作。`
                          : `确认禁用「${sel.name}」的账户？禁用后该投资人将无法登录与使用本平台服务（风控冻结）。`}
                      </p>
                      <div className="admin-drawer-actions-inline">
                        <button className="btn btn-sm btn-secondary" onClick={() => setConfirmDisable(false)}>取消</button>
                        <button className="btn btn-sm btn-danger" onClick={handleToggleDisable}>
                          {sel.disabled ? <><CheckCircle size={14} /> 确认启用</> : <><Ban size={14} /> 确认禁用</>}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="admin-action-inline">
                      <span className="admin-action-status">
                        当前：<strong className={sel.disabled ? 'text-danger' : ''}>{sel.disabled ? '已禁用（风控冻结）' : '正常'}</strong>
                      </span>
                      <button
                        className={`btn btn-sm admin-action-right ${sel.disabled ? 'btn-outline' : 'btn-outline admin-action-danger'}`}
                        onClick={() => setConfirmDisable(true)}
                      >
                        <Ban size={14} /> {sel.disabled ? '恢复启用账户' : '禁用账户'}
                      </button>
                    </div>
                  )}
                </div>

                {/* 银行卡风控（2026-11-09）：与整户冻结同属风控职责，同列在操作 tab */}
                <AdminBankCards cards={selBankCards} admin={admin} />
              </>
            )}
          </div>
          {/* 操作区已迁至 tab='actions'（2026-08-14），底部 footer 移除 */}
        </div>
      )}
    </div>
  );
}
