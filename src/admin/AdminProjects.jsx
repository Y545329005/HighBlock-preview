import { useEffect, useRef, useState } from 'react';
import { Plus, Edit3, Trash2, Save, X, Send, Undo2, EyeOff, MessageSquare, Sparkles } from 'lucide-react';
import {
  projects, events, subscriptions, getProjectById, sectors, Storage,
  logAudit, upsertContent, canEditContent, getPublishRecord, getActiveApproval,
  unpublishContent, withdrawSubmission, submitForReview, projectQuestions, replyProjectQuestion,
  testAccounts, getProjectOffering, upsertProjectOffering, removeProjectOffering,
  projectStatusOf, formatExactAmount, saveProjectDraft,
  holdings, getProjectDividendRecords, issueProjectDividend, payDividendRecord,
  exitEvents, createExitEvent, completeExitEvent, EXIT_TYPE_META,
} from '../mock/data';

/* ===== 项目管理（2026-12-06 · 按新档案模型重做）=====
   旧版表单还在编辑 valuation / status / intentDeadline / team / highlights——这些字段
   在 2026-12-01 模型重建时已经下线，前台读的是 dossier（五段双语档案）+ projectOfferings。
   结果：列表四列恒为空、保存改了不生效、72 份档案的研究内容无法运营维护。

   现版分三块：
     基础信息（title / titleEn / sector / note / featured / rank / 封面）
     研究档案（dossier：概览事实 + 业务 / 财务 / 风险 / 融资，双语）
     发售条款（projectOfferings：可认购 / 认购已结束 / 无 → 纯咨询）
   研究与发售分开保存：发售状态不触发档案发布指纹（2026-12-05 口径）。
   来源链接、图表数据仍由导入脚本维护，本版不编辑（页面上不假装可编）。 */

const BI0 = { zh: '', en: '' };
const clone = (v) => JSON.parse(JSON.stringify(v));
const bi = (v) => ({ zh: v?.zh || '', en: v?.en || '' });

const RISK_LEVELS = ['低风险', '中风险', '中高风险', '高风险'];
const ROADSHOW_STATUS = ['未開始', '進行中', '已結束'];

/* AI 草稿预览演示数据（2026-12-14 内容块试点第二批）：
   模拟「运营 AI 经 API 维护叙述段」的产物——三段块级草稿一次提交 p1，
   saveProjectDraft 校验（纯文本 / zh 必填 / bullets ≥2 / 相邻 para 拒收 / 单块 600 字）
   后返回带时效 token 的预览链接，新 tab 直达分析页签看真实渲染效果。
   business 段 en 留空一处，验证英文回落繁體 + 「以繁體為準」标注。 */
const DEMO_DRAFT_PATCH = {
  business: [
    { type: 'para', zh: 'OpenAI 的收入主要來自三條線：ChatGPT 訂閱（Plus 與企業版）、API 平台收費，以及與微軟的雲端授權分成。企業客戶占比快速上升，是當前增長的主要引擎。' },
    { type: 'kv', label: { zh: '年收入規模（年化）', en: 'Annualized revenue' }, value: { zh: '約 34 億美元（2025 年中估算）', en: '≈ US$3.4B (mid-2025 est.)' } },
    { type: 'kv', label: { zh: '企業客戶收入占比', en: 'Enterprise share' }, value: { zh: '約三成且持續上升', en: '≈30% and rising' } },
    { type: 'kv', label: { zh: '增長最快業務', en: 'Fastest-growing line' }, value: { zh: 'ChatGPT 企業版席位', en: '' } },
    { type: 'bullets', items: [
      { zh: 'Anthropic：以企業安全與 Claude 系列切入，長文本與程式碼場景口碑強', en: 'Anthropic: enterprise security and the Claude family, strong in long-context and coding' },
      { zh: 'Gemini：依託 Google 分發與 TPU 成本優勢，主打多模態與價格競爭', en: 'Gemini: Google distribution and TPU cost edge, multimodal and aggressive pricing' },
      { zh: '開源模型：Llama 等免費授權持續侵蝕入門級 API 需求', en: 'Open models: free licenses like Llama keep eroding entry-level API demand' },
    ] },
    { type: 'note', zh: '上述收入與份額為公開報導整理的未經審計估算，僅供研究參考。' },
  ],
  financial: [
    { type: 'kv', label: { zh: '年收入（年化）', en: 'Revenue (annualized)' }, value: { zh: '約 34 億美元', en: '≈ US$3.4B' } },
    { type: 'kv', label: { zh: '年虧損', en: 'Net loss' }, value: { zh: '約 50 億美元', en: '≈ US$5.0B' } },
    { type: 'kv', label: { zh: '現金儲備', en: 'Cash position' }, value: { zh: '約 10 億美元（2024 年底）', en: '≈ US$1.0B (end-2024)' } },
    { type: 'para', zh: '推理成本是最大的單一支出項。推理效率提升與自有算力滲透使單位成本逐季下降，但訓練側投入仍在放大整體虧損。' },
    { type: 'note', zh: '財務數據來自公開報導與外媒引述的內部資料，未經審計，僅供研究參考。' },
  ],
  pastDeal: [
    { type: 'para', zh: '公司歷史融資均為一級市場輪次，無公開市場交易記錄，以下為主要輪次與估值節點。' },
    { type: 'kv', label: { zh: '2025-03 軟銀領投輪', en: 'Mar 2025 SoftBank round' }, value: { zh: '投後估值 3,000 億美元 · 募資 400 億美元', en: 'US$300B post-money · US$40B raised' } },
    { type: 'kv', label: { zh: '2024-10 輪', en: 'Oct 2024 round' }, value: { zh: '投後估值 1,570 億美元 · 募資 66 億美元', en: 'US$157B post-money · US$6.6B raised' } },
    { type: 'bullets', items: [
      { zh: '估值節點間隔約六個月，漲幅反映算力與訂閱增長預期', en: 'Valuation steps about six months apart, pricing in compute and subscription growth' },
      { zh: '無二級市場流通，退出依賴併購或遠期 IPO', en: 'No secondary liquidity; exit depends on M&A or a distant IPO' },
    ] },
  ],
};
const CURRENCIES = ['USD', 'HKD', 'CNY'];

function emptyDossier() {
  return {
    intro: { zh: '', en: '' },
    founded: { zh: '', en: '' },
    region: { zh: '', en: '' },
    entity: { zh: '', en: '' },
    listing: { zh: '', en: '' },
    listingPlan: null,
    listingPlanNotes: [],
    products: { zh: '', en: '' },
    progress: { zh: '', en: '' },
    team: { zh: '', en: '' },
    highlights: { zh: '', en: '' },
    note: null,
    roadshowStatus: '已結束',
    deal: null,
    extraFacts: [],
    business: [],
    businessSources: [],
    financial: [],
    financialSources: [],
    funding: [],
    fundingSummary: null,
    pastDeal: [],
    pastDealSources: [],
    risks: [],
    overviewSources: {},
    researchSources: {},
    fundingSources: [],
  };
}

function emptyOffering() {
  return {
    status: 'open',
    currency: 'USD',
    minAmount: 50000,
    increment: 10000,
    nav: 1,
    targetAmount: 5000000,
    shareClass: 'SPV 份额',
    type: 'SPV 直接持股',
    structure: '',
    entryFee: '',
    exitFee: '',
    riskLevel: '中高风险',
    openUntil: '',
  };
}

function BiText({ label, value, onChange, multiline = false, placeholder = '' }) {
  const v = bi(value);
  const set = (lang, val) => onChange({ ...v, [lang]: val });
  const Tag = multiline ? 'textarea' : 'input';
  const common = { className: 'form-input' };
  if (multiline) common.rows = 2;
  return (
    <div className="form-group">
      <label className="form-label">{label}</label>
      <div className="form-row">
        <Tag {...common} placeholder={placeholder || '繁體原文'} value={v.zh} onChange={(e) => set('zh', e.target.value)} />
        <Tag {...common} placeholder="English（可留空）" value={v.en} onChange={(e) => set('en', e.target.value)} />
      </div>
    </div>
  );
}

function TextRows({ title, hint, rows, onAdd, onRemove, onEdit, fields }) {
  return (
    <div className="admin-form-section">
      <div className="admin-form-section-title">{title}</div>
      <div className="admin-form-section-body">
        {hint ? <p className="admin-form-hint">{hint}</p> : null}
        {(rows || []).map((row, i) => (
          <div className="admin-dossier-row" key={i}>
            {fields.map((f) => (
              <input
                key={f.key}
                className="form-input"
                placeholder={f.placeholder}
                value={f.get(row) || ''}
                onChange={(e) => onEdit(i, f.key, e.target.value)}
              />
            ))}
            <button className="btn-icon" title="删除此行" aria-label="删除此行" onClick={() => onRemove(i)}><Trash2 size={15} /></button>
          </div>
        ))}
        <button className="btn btn-md btn-secondary" onClick={onAdd}><Plus size={15} /> 添加一行</button>
      </div>
    </div>
  );
}

export default function AdminProjects({ admin = null }) {
  const [items, setItems] = useState([...projects]);
  const [filter, setFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [replyDrafts, setReplyDrafts] = useState({});
  const [, setQTick] = useState(0);
  // 投后（2026-12-06）：分红发放与退出分配——两条链此前数据层有函数、没有任何调用方，
  // 客户看到的「待发放 / 已公告」永远停在那里。
  const [divForm, setDivForm] = useState({ perShare: '', payDate: '' });
  const [divMsg, setDivMsg] = useState('');
  const [exitForm, setExitForm] = useState({ exitType: 'trade_sale', pricePerShare: '' });
  const [exitMsg, setExitMsg] = useState('');
  const [, setPostTick] = useState(0);
  const drawerRef = useRef(null);

  const refresh = () => setItems([...projects]);

  const operator = admin?.name || '运营';
  const operatorUsername = admin?.username || 'ops';

  /* ---- 发布审批（2026-11-27 本地闭环） ---- */
  const handleWithdraw = (p) => {
    if (!window.confirm(`确认撤销「${p.title}」的审批？审批单将置为已撤销，内容回到草稿（可编辑）。`)) return;
    const res = withdrawSubmission('project', p.id, { operator, operatorUsername });
    if (res.ok) refresh();
    else window.alert(res.error);
  };

  const handleSubmit = (p) => {
    const summary = String(p.changeSummary || '').trim();
    if (!summary) { window.alert('缺少变更摘要：请先编辑内容并填写变更摘要，再提交审批。'); return; }
    if (!window.confirm(`确认提交「${p.title}」进入审批？\n\n变更摘要：${summary}\n\n提交后内容编辑锁定，法务审阅通过后由 RO 签发上线。`)) return;
    const res = submitForReview('project', p.id, { operator, operatorUsername, changeSummary: summary });
    if (res.ok) refresh();
    else window.alert(res.error);
  };

  /* ---- 抽屉打开：锁背景滚动 + Esc ---- */
  const drawerOpen = showForm || !!detail;
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') closeDrawer(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  const closeDrawer = () => {
    setShowForm(false);
    setEditingId(null);
    setDetail(null);
    setErrors({});
    setDivForm({ perShare: '', payDate: '' });
    setDivMsg('');
    setExitForm({ exitType: 'trade_sale', pricePerShare: '' });
    setExitMsg('');
  };

  /* ---- 新建 / 编辑 ---- */
  const openNew = () => {
    setEditingId(null);
    setForm({
      id: `p${Date.now()}`,
      title: '', titleEn: '', sector: sectors[0], note: '',
      featured: false, rank: projects.length + 1,
      coverImage: '', coverIsSector: true,
      dossier: emptyDossier(),
      offering: null,
      changeSummary: '',
    });
    setErrors({});
    setShowForm(true);
  };

  const openEdit = (p) => {
    const guard = canEditContent('project', p.id);
    if (!guard.ok) { window.alert(guard.reason); return; }
    const offering = getProjectOffering(p.id);
    setEditingId(p.id);
    setForm({
      id: p.id,
      title: p.title || '',
      titleEn: p.titleEn || '',
      sector: p.sector || sectors[0],
      note: p.note || '',
      featured: !!p.featured,
      rank: p.rank || 0,
      coverImage: p.coverImage || '',
      coverIsSector: !!p.coverIsSector,
      dossier: clone({ ...emptyDossier(), ...(p.dossier || {}) }),
      offering: offering ? clone(offering) : null,
      changeSummary: p.changeSummary || '',
    });
    setErrors({});
    setShowForm(true);
  };

  const setField = (key, val) => setForm((f) => ({ ...f, [key]: val }));
  const setDossier = (patch) => setForm((f) => ({ ...f, dossier: { ...f.dossier, ...patch } }));
  const setOffering = (patch) => setForm((f) => ({ ...f, offering: { ...(f.offering || emptyOffering()), ...patch } }));

  const editTextRow = (key, i, field, val) => {
    const rows = [...(form.dossier[key] || [])];
    const row = { ...rows[i] };
    if (field === 'labelZh') row.label = { ...(row.label || BI0), zh: val };
    else if (field === 'valueZh') row.value = { ...(row.value || BI0), zh: val };
    else if (field === 'valueEn') row.value = { ...(row.value || BI0), en: val };
    rows[i] = row;
    setDossier({ [key]: rows });
  };
  const addRow = (key) => setDossier({ [key]: [...(form.dossier[key] || []), { label: { ...BI0 }, value: { ...BI0 }, note: null }] });
  const removeRow = (key, i) => setDossier({ [key]: (form.dossier[key] || []).filter((_, idx) => idx !== i) });

  const editFunding = (i, field, val) => {
    const rows = [...(form.dossier.funding || [])];
    const row = { ...rows[i] };
    if (field === 'roundZh') row.round = { ...(row.round || BI0), zh: val };
    else if (field === 'dateZh') row.date = { ...(row.date || BI0), zh: val };
    else if (field === 'amountNoteZh') row.amountNote = { ...(row.amountNote || BI0), zh: val };
    else if (field === 'valuationText') row.valuationText = val;
    else if (field === 'reported') row.reported = !!val;
    else if (field === 'chartMonth') row.chartMonth = val;
    rows[i] = row;
    setDossier({ funding: rows });
  };
  const addFunding = () => setDossier({ funding: [...(form.dossier.funding || []), {
    round: { ...BI0 }, date: { ...BI0 }, investors: null, leadInvestors: null,
    amount: null, amountText: null, amountNote: { ...BI0 }, amountQualifier: '',
    valuation: null, valuationText: null, valuationNote: null, valuationQualifier: '',
    chartMonth: '', reported: false, sources: [], currency: 'USD',
  }] });

  const handleSave = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = '请输入项目名称';
    if (!String(form.changeSummary || '').trim()) errs.changeSummary = '请填写变更摘要（提交审批时随工单送审）';
    if (form.offering) {
      if (!(Number(form.offering.minAmount) > 0)) errs.offering = '起投金额必须大于 0';
      else if (!(Number(form.offering.increment) > 0)) errs.offering = '递增金额必须大于 0';
      else if (!(Number(form.offering.nav) > 0)) errs.offering = '认购净值必须大于 0';
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const payload = {
      id: form.id,
      title: form.title.trim(),
      titleEn: String(form.titleEn || '').trim(),
      sector: form.sector,
      note: String(form.note || '').trim(),
      featured: !!form.featured,
      rank: Number(form.rank) || 0,
      coverImage: String(form.coverImage || '').trim() || null,
      coverIsSector: !!form.coverIsSector,
      dossier: clone(form.dossier),
      changeSummary: String(form.changeSummary || '').trim(),
    };
    const res = upsertContent('project', payload, { operator });
    if (!res.ok) { setErrors({ title: res.error }); return; }

    if (form.offering) {
      const ores = upsertProjectOffering(form.id, form.offering, { operator });
      if (!ores.ok) { setErrors({ offering: ores.error }); refresh(); return; }
    } else if (getProjectOffering(form.id)) {
      removeProjectOffering(form.id, { operator });
    }
    refresh();
    closeDrawer();
  };

  /* ---- 删除 / 下架 ---- */
  const canDelete = (id) => {
    const hasSub = subscriptions.some((s) => s.projectId === id);
    const hasEvent = events.some((e) => e.projectId === id);
    const pubRec = getPublishRecord('project', id);
    const isLive = !!(pubRec && pubRec.live);
    return !hasSub && !hasEvent && !isLive;
  };

  const handleUnpublish = (id) => {
    const proj = projects.find((p) => p.id === id);
    if (!proj) return;
    if (!window.confirm(`确认下架项目「${proj.title}」？前台将不再展示，审批记录留痕，可在发布审批页回滚恢复。`)) return;
    const res = unpublishContent('project', id, { operator });
    if (res && res.ok === false) { window.alert(res.error || '下架失败'); return; }
    refresh();
  };

  const handleDelete = (id) => {
    if (!canDelete(id)) return;
    const proj = projects.find((p) => p.id === id);
    if (!window.confirm(`确认删除项目「${proj?.title}」？`)) return;
    const idx = projects.findIndex((p) => p.id === id);
    if (idx > -1) projects.splice(idx, 1);
    logAudit({ operator, category: 'project', action: 'delete', target: proj?.title || id, targetId: id, note: '删除项目档案' });
    Storage.save();
    refresh();
  };

  /* ---- 列表筛选：按可行动性 / 档案属性，不按旧 status ---- */
  const rows = items
    .filter((p) => {
      const st = projectStatusOf(p.id);
      if (filter === 'featured') return !!p.featured;
      if (filter === 'open') return st === 'open';
      if (filter === 'wait') return st === 'wait';
      if (filter === 'ended') return st === 'ended';
      return true;
    })
    .filter((p) => !keyword.trim() || [p.title, p.titleEn, p.sector, p.id].some((v) => String(v || '').toLowerCase().includes(keyword.trim().toLowerCase())));

  const detailProject = detail ? getProjectById(detail) : null;
  const detailOffering = detailProject ? getProjectOffering(detailProject.id) : null;
  const detailPubRec = detailProject ? getPublishRecord('project', detailProject.id) : null;
  const detailQuestions = detailProject ? projectQuestions.filter((q) => q.projectId === detailProject.id) : [];
  const userNameOf = (uid) => Object.values(testAccounts).find((a) => a.id === uid)?.name || uid || '未关联账户';
  // 投后派生（读模块数组，setPostTick 触发重算）
  const detailHoldings = detailProject ? holdings.filter((h) => h.projectId === detailProject.id) : [];
  const detailShares = detailHoldings.reduce((s, h) => s + (h.shares || 0), 0);
  const detailDividends = detailProject ? getProjectDividendRecords(detailProject.id) : [];
  const pendingDividends = detailDividends.filter((r) => r.status !== 'paid');
  const detailExits = detailProject ? exitEvents.filter((e) => e.projectId === detailProject.id) : [];
  const activeExit = detailExits.find((e) => e.status !== 'completed') || null;

  const afterPostAction = (msg, setter) => {
    setter(msg);
    refresh();
    setPostTick((n) => n + 1);
  };

  const handleIssueDividend = () => {
    if (!detailProject) return;
    const res = issueProjectDividend(
      { projectId: detailProject.id, perShare: divForm.perShare, payDate: divForm.payDate },
      operator,
    );
    if (!res.ok) { setDivMsg(res.error); return; }
    setDivForm({ perShare: '', payDate: '' });
    afterPostAction(`已生成 ${res.records.length} 条待发放记录（合计 HK$ ${formatExactAmount(res.records.reduce((s, r) => s + r.amount, 0))}）`, setDivMsg);
  };

  const handlePayDividend = (id) => {
    const res = payDividendRecord(id, operator);
    afterPostAction(res.ok ? `已发放 HK$ ${formatExactAmount(res.amount)}` : res.error, setDivMsg);
  };

  const handlePayAllDividends = () => {
    if (!pendingDividends.length) return;
    if (!window.confirm(`确认发放 ${pendingDividends.length} 笔分红？发放后立即计入客户资金账户与交易流水。`)) return;
    let paid = 0;
    let err = '';
    pendingDividends.forEach((r) => {
      const res = payDividendRecord(r.id, operator);
      if (res.ok) paid += 1;
      else err = res.error;
    });
    afterPostAction(paid ? `已发放 ${paid} 笔${err ? ` · ${err}` : ''}` : (err || '没有可发放的记录'), setDivMsg);
  };

  const handleCreateExit = () => {
    if (!detailProject) return;
    if (!window.confirm('发起退出分配：客户将在持仓页看到公告并确认收款明细，平台确认到账后持仓移除。确认发起？')) return;
    const res = createExitEvent(
      { projectId: detailProject.id, exitType: exitForm.exitType, pricePerShare: exitForm.pricePerShare },
      operator,
    );
    if (!res.ok) { setExitMsg(res.error); return; }
    setExitForm((f) => ({ ...f, pricePerShare: '' }));
    afterPostAction(`已发起，净回款 HK$ ${formatExactAmount(res.event.netAmount)}，等待客户确认收款明细`, setExitMsg);
  };

  const handleCompleteExit = (id) => {
    if (!window.confirm('确认已向客户打款并完成分配？完成后该持仓移除，不可撤回。')) return;
    const res = completeExitEvent(id, operator);
    afterPostAction(res.ok ? `已完成分配，净回款 HK$ ${formatExactAmount(res.paidTotal)}` : res.error, setExitMsg);
  };

  const handleReplyQuestion = (qid) => {
    const text = String(replyDrafts[qid] || '').trim();
    if (!text) { window.alert('请输入回复内容'); return; }
    const rec = replyProjectQuestion(qid, text, operator);
    if (!rec) return;
    setReplyDrafts((prev) => ({ ...prev, [qid]: '' }));
    setQTick((n) => n + 1);
  };

  // 发布状态（单一出口）：contentBizBadge 只表达「有副行」的场景，已发布且无改动会返回 null，
  // 直接拿来当状态会显示成「未提交」——这里补齐四态。
  const publishState = (id) => {
    const act = getActiveApproval('project', id);
    if (act) return { text: act.status === 'legal_reviewing' ? '审批中 · 法务审阅' : '审批中 · RO 签发', cls: 'admin-status-pending' };
    const rec = getPublishRecord('project', id);
    if (rec?.live) return rec.pendingChanges ? { text: '有修改待重审', cls: 'admin-status-pending' } : { text: '已发布', cls: 'admin-status-approved' };
    if (rec) return { text: '草稿（未上线）', cls: 'admin-status-closed' };
    return { text: '未提交', cls: 'admin-status-closed' };
  };

  const statusPill = (pid) => {
    const st = projectStatusOf(pid);
    if (st === 'open') return <span className="status-badge admin-status-approved">可认购</span>;
    if (st === 'wait') return <span className="status-badge admin-status-pending">认购已结束</span>;
    return <span className="status-badge admin-status-closed">纯咨询</span>;
  };

  const featuredCount = items.filter((p) => p.featured).length;
  const openCount = items.filter((p) => projectStatusOf(p.id) === 'open').length;

  /* AI 草稿预览（2026-12-14 演示入口）：真实链路是运营 AI 调 API 存草稿、拿到带时效
     token 的预览链接；这里用演示数据走同一个 saveProjectDraft（同套校验），
     新 tab 直达 p1 分析页签，维护人在提交审批前自查块渲染效果。 */
  const previewAIDraft = () => {
    const res = saveProjectDraft('p1', DEMO_DRAFT_PATCH);
    if (!res || res.ok === false) {
      window.alert(`草稿校验未通过：${(res?.errors?.length && res.errors.join('；')) || res?.error || '未知错误'}`);
      return;
    }
    const base = `${window.location.origin}${window.location.pathname}`;
    window.open(`${base}${res.hash}`, '_blank');
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>项目档案</h1>
        <span className="text-muted admin-header-summary">
          共 {items.length} 条 · 精选 {featuredCount} · 可认购 {openCount}
        </span>
        <button className="btn btn-md" onClick={previewAIDraft}><Sparkles size={16} /> AI 草稿预览（演示）</button>
        <button className="btn btn-md btn-primary" onClick={openNew}><Plus size={16} /> 新建档案</button>
      </div>

      <div className="admin-filter-row">
        {[
          ['all', '全部'],
          ['featured', '精选'],
          ['open', '可认购'],
          ['wait', '认购已结束'],
          ['ended', '纯咨询'],
        ].map(([k, label]) => (
          <button key={k} className={`admin-filter-btn ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{label}</button>
        ))}
        <input
          className="admin-search-input"
          placeholder="搜索项目名称 / 赛道"
          aria-label="搜索项目名称 / 赛道"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      {drawerOpen && <div className="admin-drawer-mask" onClick={closeDrawer} />}
      {drawerOpen && (
        <div className="admin-drawer admin-drawer--xl" role="dialog" aria-label={showForm ? (editingId ? '编辑档案' : '新建档案') : (detailProject?.title || '')} ref={drawerRef}>
          <div className="admin-drawer-head">
            <h3 className="admin-drawer-title">{showForm ? (editingId ? `编辑档案 · ${form.title || form.id}` : '新建项目档案') : (detailProject?.title || '')}</h3>
            <button className="btn-icon" title="关闭" aria-label="关闭" onClick={closeDrawer}><X size={18} /></button>
          </div>

          <div className="admin-drawer-body">
            {showForm ? (
              <>
                <div className="admin-form-section">
                  <div className="admin-form-section-title">基础信息</div>
                  <div className="admin-form-section-body">
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label"><span className="required-mark">*</span>项目名称（繁體）</label>
                        <input className={`form-input${errors.title ? ' field-error' : ''}`} value={form.title} onChange={(e) => setField('title', e.target.value)} placeholder="例如：SpaceX" />
                        {errors.title && <span className="form-error">{errors.title}</span>}
                      </div>
                      <div className="form-group">
                        <label className="form-label">English 名称</label>
                        <input className="form-input" value={form.titleEn} onChange={(e) => setField('titleEn', e.target.value)} placeholder="SpaceX" />
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">赛道</label>
                        <select className="form-input" value={form.sector} onChange={(e) => setField('sector', e.target.value)}>
                          {sectors.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div className="form-group">
                        <label className="form-label">排序（rank）</label>
                        <input type="number" className="form-input" value={form.rank} onChange={(e) => setField('rank', Number(e.target.value) || 0)} />
                      </div>
                    </div>
                    <div className="form-group">
                      <label className="form-label">一句话说明（note）</label>
                      <input className="form-input" value={form.note} onChange={(e) => setField('note', e.target.value)} placeholder="列表卡下方的一句话，可留空" />
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">封面图 URL</label>
                        <input className="form-input" value={form.coverImage} onChange={(e) => setField('coverImage', e.target.value)} placeholder="images/projects/p2.jpg" />
                      </div>
                      <div className="form-group">
                        <label className="form-label">卡片位置</label>
                        <label className="admin-check-line">
                          <input type="checkbox" checked={form.featured} onChange={(e) => setField('featured', e.target.checked)} /> 精选（列表前两张大卡）
                        </label>
                        <label className="admin-check-line">
                          <input type="checkbox" checked={form.coverIsSector} onChange={(e) => setField('coverIsSector', e.target.checked)} /> 无实景图时用赛道示意（封面标「賽道示意」）
                        </label>
                      </div>
                    </div>
                    {form.coverImage ? (
                      <div className="admin-cover-preview">
                        <img src={form.coverImage} alt="封面预览" />
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="admin-form-section">
                  <div className="admin-form-section-title">研究档案 · 概览</div>
                  <div className="admin-form-section-body">
                    <BiText label="项目简介" value={form.dossier.intro} onChange={(v) => setDossier({ intro: v })} multiline />
                    <div className="form-row">
                      <BiText label="成立时间" value={form.dossier.founded} onChange={(v) => setDossier({ founded: v })} />
                      <BiText label="地区" value={form.dossier.region} onChange={(v) => setDossier({ region: v })} />
                    </div>
                    <div className="form-row">
                      <BiText label="公司 / 营运主体" value={form.dossier.entity} onChange={(v) => setDossier({ entity: v })} />
                      <BiText label="股票代码 / 上市地" value={form.dossier.listing} onChange={(v) => setDossier({ listing: v })} />
                    </div>
                    <BiText label="产品与服务" value={form.dossier.products} onChange={(v) => setDossier({ products: v })} multiline />
                    <BiText label="进展" value={form.dossier.progress} onChange={(v) => setDossier({ progress: v })} multiline />
                    <BiText label="核心团队" value={form.dossier.team} onChange={(v) => setDossier({ team: v })} multiline />
                    <BiText label="业务概要" value={form.dossier.highlights} onChange={(v) => setDossier({ highlights: v })} multiline />
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label">路演状态</label>
                        <select className="form-input" value={form.dossier.roadshowStatus || '已結束'} onChange={(e) => setDossier({ roadshowStatus: e.target.value })}>
                          {ROADSHOW_STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </div>
                      <div className="form-group">
                        <label className="form-label">内容分级（派生）</label>
                        <div className="admin-readonly-line">
                          {form.offering || form.dossier.deal ? '公开研究 + PI 交易层' : '公开研究（纯咨询）'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <TextRows
                  title="研究档案 · 业务要点"
                  hint="表格行直接进入详情页「业务概要」。标签与值均为繁體原文，英文可留空（前端回落繁體）。"
                  rows={form.dossier.business}
                  onAdd={() => addRow('business')}
                  onRemove={(i) => removeRow('business', i)}
                  onEdit={(i, f, v) => editTextRow('business', i, f, v)}
                  fields={[
                    { key: 'labelZh', placeholder: '标签（繁）', get: (r) => r.label?.zh },
                    { key: 'valueZh', placeholder: '内容（繁）', get: (r) => r.value?.zh },
                    { key: 'valueEn', placeholder: 'English（可留空）', get: (r) => r.value?.en },
                  ]}
                />
                <TextRows
                  title="研究档案 · 财务指标"
                  hint="没有数值的指标不要造；留空即不显示。"
                  rows={form.dossier.financial}
                  onAdd={() => addRow('financial')}
                  onRemove={(i) => removeRow('financial', i)}
                  onEdit={(i, f, v) => editTextRow('financial', i, f, v)}
                  fields={[
                    { key: 'labelZh', placeholder: '指标（繁）', get: (r) => r.label?.zh },
                    { key: 'valueZh', placeholder: '数值 / 说明（繁）', get: (r) => r.value?.zh },
                    { key: 'valueEn', placeholder: 'English（可留空）', get: (r) => r.value?.en },
                  ]}
                />
                <TextRows
                  title="研究档案 · 风险提示"
                  rows={form.dossier.risks}
                  onAdd={() => addRow('risks')}
                  onRemove={(i) => removeRow('risks', i)}
                  onEdit={(i, f, v) => editTextRow('risks', i, f, v)}
                  fields={[
                    { key: 'labelZh', placeholder: '风险类别（繁）', get: (r) => r.label?.zh },
                    { key: 'valueZh', placeholder: '说明（繁）', get: (r) => r.value?.zh },
                    { key: 'valueEn', placeholder: 'English（可留空）', get: (r) => r.value?.en },
                  ]}
                />

                <div className="admin-form-section">
                  <div className="admin-form-section-title">研究档案 · 融资轮次</div>
                  <div className="admin-form-section-body">
                    <p className="admin-form-hint">只编辑页面会读的字段；融资金额的结构化数值与来源链接仍由导入脚本维护。</p>
                    {(form.dossier.funding || []).map((row, i) => (
                      <div className="admin-dossier-row admin-dossier-row--funding" key={i}>
                        <input className="form-input" placeholder="轮次（繁）" value={row.round?.zh || ''} onChange={(e) => editFunding(i, 'roundZh', e.target.value)} />
                        <input className="form-input" placeholder="日期 YYYY-MM-DD" value={row.date?.zh || ''} onChange={(e) => editFunding(i, 'dateZh', e.target.value)} />
                        <input className="form-input" placeholder="金额说明（繁）" value={row.amountNote?.zh || ''} onChange={(e) => editFunding(i, 'amountNoteZh', e.target.value)} />
                        <input className="form-input" placeholder="估值说明（可留空）" value={row.valuationText || ''} onChange={(e) => editFunding(i, 'valuationText', e.target.value)} />
                        <button className="btn-icon" title="删除此行" aria-label="删除此行" onClick={() => setDossier({ funding: form.dossier.funding.filter((_, idx) => idx !== i) })}><Trash2 size={15} /></button>
                      </div>
                    ))}
                    <button className="btn btn-md btn-secondary" onClick={addFunding}><Plus size={15} /> 添加一轮</button>
                  </div>
                </div>

                <div className="admin-form-section">
                  <div className="admin-form-section-title">发售条款（PI 交易层）</div>
                  <div className="admin-form-section-body">
                    <label className="admin-check-line">
                      <input
                        type="checkbox"
                        checked={!!form.offering}
                        onChange={(e) => setField('offering', e.target.checked ? emptyOffering() : null)}
                      /> 该项目开放认购（取消勾选 = 回到纯咨询）
                    </label>
                    {form.offering ? (
                      <>
                        <div className="form-row">
                          <div className="form-group">
                            <label className="form-label">状态</label>
                            <select className="form-input" value={form.offering.status} onChange={(e) => setOffering({ status: e.target.value })}>
                              <option value="open">可认购</option>
                              <option value="wait">认购已结束</option>
                            </select>
                          </div>
                          <div className="form-group">
                            <label className="form-label">币种</label>
                            <select className="form-input" value={form.offering.currency} onChange={(e) => setOffering({ currency: e.target.value })}>
                              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                            </select>
                          </div>
                        </div>
                        <div className="form-row">
                          <div className="form-group">
                            <label className="form-label">起投金额</label>
                            <input type="number" className="form-input" value={form.offering.minAmount} onChange={(e) => setOffering({ minAmount: e.target.value })} />
                          </div>
                          <div className="form-group">
                            <label className="form-label">递增金额</label>
                            <input type="number" className="form-input" value={form.offering.increment} onChange={(e) => setOffering({ increment: e.target.value })} />
                          </div>
                        </div>
                        <div className="form-group">
                          <label className="form-label">本轮总额度（进度环分母）</label>
                          <input type="number" className="form-input" value={form.offering.targetAmount ?? ''} onChange={(e) => setOffering({ targetAmount: e.target.value })} placeholder="例如：5000000" />
                          <p className="admin-form-hint">进度 = 已冻结/已确认订单额 ÷ 总额度；留空则不显示进度环。</p>
                        </div>
                        <div className="form-row">
                          <div className="form-group">
                            <label className="form-label">认购净值（份额 = 金额 ÷ 净值）</label>
                            <input type="number" step="0.01" className="form-input" value={form.offering.nav} onChange={(e) => setOffering({ nav: e.target.value })} />
                          </div>
                          <div className="form-group">
                            <label className="form-label">截止日（可留空）</label>
                            <input type="date" className="form-input" value={form.offering.openUntil || ''} onChange={(e) => setOffering({ openUntil: e.target.value })} />
                          </div>
                        </div>
                        <div className="form-row">
                          <div className="form-group">
                            <label className="form-label">份额类别</label>
                            <input className="form-input" value={form.offering.shareClass} onChange={(e) => setOffering({ shareClass: e.target.value })} />
                          </div>
                          <div className="form-group">
                            <label className="form-label">持有结构</label>
                            <input className="form-input" value={form.offering.type} onChange={(e) => setOffering({ type: e.target.value })} />
                          </div>
                        </div>
                        <div className="form-group">
                          <label className="form-label">结构说明</label>
                          <input className="form-input" value={form.offering.structure} onChange={(e) => setOffering({ structure: e.target.value })} placeholder="例如：开曼 SPV · 单一项目" />
                        </div>
                        <div className="form-row">
                          <div className="form-group">
                            <label className="form-label">前端费用</label>
                            <input className="form-input" value={form.offering.entryFee} onChange={(e) => setOffering({ entryFee: e.target.value })} placeholder="2%（认购时）" />
                          </div>
                          <div className="form-group">
                            <label className="form-label">退出费用</label>
                            <input className="form-input" value={form.offering.exitFee} onChange={(e) => setOffering({ exitFee: e.target.value })} placeholder="无" />
                          </div>
                        </div>
                        <div className="form-group">
                          <label className="form-label">产品风险等级（适当性用）</label>
                          <select className="form-input" value={form.offering.riskLevel} onChange={(e) => setOffering({ riskLevel: e.target.value })}>
                            {RISK_LEVELS.map((r) => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </div>
                        {errors.offering ? <span className="form-error">{errors.offering}</span> : null}
                      </>
                    ) : (
                      <p className="admin-form-hint">无发售条款 = 前台只展示研究档案、资料申请与咨询，不出现金额 / 费率 / 认购按钮。</p>
                    )}
                  </div>
                </div>

                <div className="admin-form-section">
                  <div className="admin-form-section-title">提交</div>
                  <div className="admin-form-section-body">
                    <div className="form-group">
                      <label className="form-label"><span className="required-mark">*</span>变更摘要</label>
                      <textarea className={`form-input${errors.changeSummary ? ' field-error' : ''}`} rows={3} value={form.changeSummary} onChange={(e) => setField('changeSummary', e.target.value)} placeholder="这次改了什么、为什么改；提交审批时随工单送审" />
                      {errors.changeSummary && <span className="form-error">{errors.changeSummary}</span>}
                    </div>
                    <p className="admin-form-hint">来源链接、图表数据与历史交易段落仍由项目导入脚本维护；本版不编辑，避免页面假装可编。</p>
                  </div>
                </div>
              </>
            ) : detailProject ? (
              <>
                <div className="detail-stat-row">
                  <div className="detail-stat"><span className="detail-stat-label">赛道</span><span className="detail-stat-value">{detailProject.sector || '—'}</span></div>
                  <div className="detail-stat"><span className="detail-stat-label">状态</span><span className="detail-stat-value">{statusPill(detailProject.id)}</span></div>
                  <div className="detail-stat"><span className="detail-stat-label">精选</span><span className="detail-stat-value">{detailProject.featured ? '是' : '否'} · R{detailProject.rank}</span></div>
                </div>
                <p className="admin-form-hint">
                  发布状态：{publishState(detailProject.id).text}
                  {detailOffering ? ` · 发售 ${detailOffering.currency} ${formatExactAmount(detailOffering.minAmount)} 起` : ' · 纯咨询'}
                </p>
                <p className="admin-form-hint">项目简介</p>
                <p className="admin-dossier-intro">{detailProject.dossier?.intro?.zh || '（未填写）'}</p>

                <div className="admin-drawer-actions admin-drawer-actions--inline">
                  {getActiveApproval('project', detailProject.id) ? (
                    <button className="btn btn-md btn-secondary" onClick={() => { handleWithdraw(detailProject); closeDrawer(); }}><Undo2 size={15} /> 撤销提交</button>
                  ) : (
                    detailPubRec && (!detailPubRec.live || detailPubRec.pendingChanges) ? (
                      <button className="btn btn-md btn-primary" onClick={() => { handleSubmit(detailProject); closeDrawer(); }}><Send size={15} /> 提交审批</button>
                    ) : null
                  )}
                  {detailPubRec?.live ? (
                    <button className="btn btn-md btn-secondary" onClick={() => { handleUnpublish(detailProject.id); closeDrawer(); }}><EyeOff size={15} /> 下架</button>
                  ) : null}
                  <button className="btn btn-md btn-secondary" onClick={() => { const p = detailProject; closeDrawer(); openEdit(p); }}><Edit3 size={15} /> 编辑档案</button>
                </div>

                <div className="admin-form-section">
                  <div className="admin-form-section-title">客户提问（{detailQuestions.filter((q) => (q.status || 'open') !== 'replied').length} 待回复 / 共 {detailQuestions.length}）</div>
                  <div className="admin-form-section-body">
                    {detailQuestions.length === 0 ? (
                      <p className="admin-form-hint">暂无提问。</p>
                    ) : detailQuestions.map((q) => (
                      <div className="admin-question" key={q.id}>
                        <div className="admin-question-head">
                          <strong>{q.userName || userNameOf(q.userId)}</strong>
                          <span className="text-muted text-sm">{q.at}</span>
                          <span className={`status-badge ${(q.status || 'open') === 'replied' ? 'admin-status-approved' : 'admin-status-pending'}`}>
                            {(q.status || 'open') === 'replied' ? '已回复' : '待回复'}
                          </span>
                        </div>
                        <p className="admin-question-text">{q.text}</p>
                        {q.reply ? (
                          <div className="admin-question-reply"><p><strong>回复：</strong>{q.reply}</p><p className="text-muted text-sm">{q.repliedAt}</p></div>
                        ) : (
                          <div className="admin-question-form">
                            <textarea className="form-input" rows={2} placeholder="回复内容（写出下一步，不承诺收益）" value={replyDrafts[q.id] || ''} onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))} />
                            <button className="btn btn-md btn-primary" onClick={() => handleReplyQuestion(q.id)}><MessageSquare size={15} /> 回复</button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="admin-form-section">
                  <div className="admin-form-section-title">投后 · 分红（{pendingDividends.length} 笔待发放 / 共 {detailDividends.length} 笔）</div>
                  <div className="admin-form-section-body">
                    {detailHoldings.length === 0 ? (
                      <p className="admin-form-hint">该项目暂无持仓，无法发起分红。</p>
                    ) : (
                      <>
                        <div className="admin-postop-form">
                          <div className="admin-postop-field">
                            <label htmlFor="div-per-share">每份分红（HKD）</label>
                            <input
                              id="div-per-share"
                              className="form-input"
                              type="number"
                              min="0"
                              step="0.01"
                              placeholder="例如 80"
                              value={divForm.perShare}
                              onChange={(e) => setDivForm((f) => ({ ...f, perShare: e.target.value }))}
                            />
                          </div>
                          <div className="admin-postop-field">
                            <label htmlFor="div-pay-date">发放日</label>
                            <input
                              id="div-pay-date"
                              className="form-input"
                              type="date"
                              value={divForm.payDate}
                              onChange={(e) => setDivForm((f) => ({ ...f, payDate: e.target.value }))}
                            />
                          </div>
                          <button className="btn btn-md btn-primary" onClick={handleIssueDividend}>发起分红</button>
                          {pendingDividends.length > 1 ? (
                            <button className="btn btn-md btn-secondary" onClick={handlePayAllDividends}>全部发放</button>
                          ) : null}
                        </div>
                        <p className="admin-form-hint">
                          按当前持仓 {detailShares.toLocaleString()} 份为每位持有人生成一条待发放记录；份额在此刻快照，之后改持仓不影响已发起的记录。
                        </p>
                      </>
                    )}
                    {divMsg ? <p className="admin-form-hint">{divMsg}</p> : null}
                    {detailDividends.length === 0 ? (
                      <p className="admin-form-hint">暂无分红记录。</p>
                    ) : detailDividends.map((r) => (
                      <div className="admin-postop-row" key={r.id}>
                        <span className="admin-postop-main">
                          <strong>HK$ {formatExactAmount(r.amount)}</strong>
                          <span className="text-muted text-sm">
                            {userNameOf(r.userId)} · {r.shares} 份 × HK$ {formatExactAmount(r.perShare)} · 发放日 {r.payDate}
                            {r.paidAt ? ` · ${r.paidAt} 已发放` : ''}
                          </span>
                        </span>
                        <span className={`status-badge ${r.status === 'paid' ? 'admin-status-approved' : 'admin-status-pending'}`}>
                          {r.status === 'paid' ? '已发放' : '待发放'}
                        </span>
                        {r.status !== 'paid' ? (
                          <button className="btn btn-md btn-secondary" onClick={() => handlePayDividend(r.id)}>发放</button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="admin-form-section">
                  <div className="admin-form-section-title">投后 · 退出分配（{detailExits.length} 笔）</div>
                  <div className="admin-form-section-body">
                    {pendingDividends.length ? (
                      <p className="admin-form-hint">
                        该项目还有 {pendingDividends.length} 笔分红未发放——完成退出会移除持仓，需先结清分红才能完成分配。
                      </p>
                    ) : null}
                    {exitMsg ? <p className="admin-form-hint">{exitMsg}</p> : null}
                    {detailExits.map((ev) => {
                      const meta = EXIT_TYPE_META[ev.exitType] || { label: ev.exitType };
                      const statusText = ev.status === 'completed' ? '已完成' : ev.status === 'paying' ? '待平台确认到账' : '等待客户确认收款明细';
                      return (
                        <div className="admin-postop-card" key={ev.id}>
                          <div className="admin-postop-card-head">
                            <strong>{meta.label} · {ev.orderNo}</strong>
                            <span className={`status-badge ${ev.status === 'completed' ? 'admin-status-approved' : 'admin-status-pending'}`}>{statusText}</span>
                          </div>
                          <div className="admin-postop-kv">
                            <span>每份对价</span><b>HK$ {formatExactAmount(ev.pricePerShare)}</b>
                            <span>覆盖份额</span><b>{ev.totalShares.toLocaleString()} 份</b>
                            <span>本金</span><b>HK$ {formatExactAmount(ev.costAmount)}</b>
                            <span>毛收益</span><b>HK$ {formatExactAmount(ev.gainAmount)}</b>
                            <span>Carry（{ev.carryRate}）</span><b>−HK$ {formatExactAmount(ev.carryAmount)}</b>
                            <span>净回款</span><b>HK$ {formatExactAmount(ev.netAmount)}</b>
                          </div>
                          <p className="admin-form-hint">
                            发起 {ev.createdAt || '—'}
                            {ev.confirmedAt ? ` · 客户确认 ${ev.confirmedAt}` : ''}
                            {ev.completedAt ? ` · 完成 ${ev.completedAt}` : ''}
                          </p>
                          {ev.status === 'paying' ? (
                            <div className="admin-drawer-actions admin-drawer-actions--inline">
                              <button className="btn btn-md btn-primary" onClick={() => handleCompleteExit(ev.id)}>确认到账并完成分配</button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                    {!activeExit && detailHoldings.length > 0 ? (
                      <div className="admin-postop-form">
                        <div className="admin-postop-field">
                          <label htmlFor="exit-type">退出方式</label>
                          <select
                            id="exit-type"
                            className="form-input"
                            value={exitForm.exitType}
                            onChange={(e) => setExitForm((f) => ({ ...f, exitType: e.target.value }))}
                          >
                            {Object.entries(EXIT_TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                          </select>
                        </div>
                        <div className="admin-postop-field">
                          <label htmlFor="exit-price">每份对价（HKD）</label>
                          <input
                            id="exit-price"
                            className="form-input"
                            type="number"
                            min="0"
                            step="1"
                            placeholder="例如 9600"
                            value={exitForm.pricePerShare}
                            onChange={(e) => setExitForm((f) => ({ ...f, pricePerShare: e.target.value }))}
                          />
                        </div>
                        <button className="btn btn-md btn-primary" onClick={handleCreateExit}>发起退出分配</button>
                      </div>
                    ) : null}
                    {detailHoldings.length === 0 && !detailExits.length ? (
                      <p className="admin-form-hint">该项目暂无持仓，无可发起的退出分配。</p>
                    ) : null}
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {showForm && (
            <div className="admin-drawer-actions">
              <button className="btn btn-md btn-secondary" onClick={closeDrawer}>取消</button>
              <button className="btn btn-md btn-primary" onClick={handleSave}><Save size={15} /> 保存档案</button>
            </div>
          )}
        </div>
      )}

      <div className="admin-table admin-table--dossiers">
        <div className="admin-table-header">
          <span className="col-name">项目</span>
          <span className="col-sector">赛道</span>
          <span className="col-featured">精选 / 排序</span>
          <span className="col-offering">发售</span>
          <span className="col-status">发布</span>
          <span className="col-actions">操作</span>
        </div>
        {rows.map((p) => {
          const offering = getProjectOffering(p.id);
          const st = projectStatusOf(p.id);
          const pub = publishState(p.id);
          return (
            <div
              key={p.id}
              className="admin-table-row"
              role="button"
              tabIndex={0}
              onClick={() => setDetail(p.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setDetail(p.id); } }}
            >
              <span className="col-name">
                <strong>{p.title}</strong>
                <span className="text-muted text-sm">{p.titleEn || p.id}{p.note ? ` · ${p.note}` : ''}</span>
              </span>
              <span className="col-sector">{p.sector}</span>
              <span className="col-featured">
                {p.featured ? <span className="status-badge admin-status-approved">精选</span> : <span className="text-muted">—</span>}
                <span className="text-muted text-sm">R{p.rank}</span>
              </span>
              <span className="col-offering">
                {offering ? (
                  <>
                    <span>{offering.currency} {formatExactAmount(offering.minAmount)} 起</span>
                    <span className="text-muted text-sm">{st === 'open' ? '可认购' : '认购已结束'}</span>
                  </>
                ) : (
                  <span className="text-muted">纯咨询</span>
                )}
              </span>
              <span className="col-status">
                <span className={`status-badge ${pub.cls}`}>{pub.text}</span>
              </span>
              <span className="col-actions">
                <button className="btn-icon" title="编辑" aria-label="编辑" onClick={(e) => { e.stopPropagation(); openEdit(p); }}><Edit3 size={15} /></button>
                {getActiveApproval('project', p.id) ? (
                  <button className="btn-icon" title="撤销提交" aria-label="撤销提交" onClick={(e) => { e.stopPropagation(); handleWithdraw(p); }}><Undo2 size={15} /></button>
                ) : (
                  getPublishRecord('project', p.id) && (!getPublishRecord('project', p.id).live || getPublishRecord('project', p.id).pendingChanges) ? (
                    <button className="btn-icon" title="提交审批" aria-label="提交审批" onClick={(e) => { e.stopPropagation(); handleSubmit(p); }}><Send size={15} /></button>
                  ) : null
                )}
                {canDelete(p.id) ? (
                  <button className="btn-icon" title="删除（未上线且无关联记录）" aria-label="删除" onClick={(e) => { e.stopPropagation(); handleDelete(p.id); }}><Trash2 size={15} /></button>
                ) : null}
              </span>
            </div>
          );
        })}
        {rows.length === 0 && <div className="admin-table-row"><span className="admin-table-empty">暂无符合条件的项目档案</span></div>}
      </div>
    </div>
  );
}
