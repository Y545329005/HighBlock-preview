import { useEffect, useState } from 'react';
import { ArrowLeft, Check, ExternalLink, FileText, Star } from 'lucide-react';
import {
  getLiveProjectById,
  getLiveProjects,
  contentText,
  projectTitle,
  projectLogos,
  isProjectFavorite,
  toggleProjectFavorite,
  isCompared,
  toggleCompare,
  getCompareProjects,
  getInterest,
  addInterest,
  getMaterialRequest,
  addMaterialRequest,
  addProjectQuestion,
  projectQuestions,
  recordProjectView,
  subscriptions,
  currentUser,
  getInvestorNo,
  getProjectOffering,
  getActiveProjectOrder,
  getProjectOrders,
  getAvailableBalance,
  getTradePinState,
  submitProjectOrder,
  cancelProjectOrder,
  confirmProjectOrder,
  refundProjectOrder,
  formatExactAmount,
  getSuitability,
  getMySuitabilityReview,
  submitSuitabilityReview,
} from '../mock/data';
import AccountManager from '../components/AccountManager';
import SignaturePad from '../components/SignaturePad';
import PiLock, { usePiGate } from '../components/PiLock';
import FundingChart from '../components/FundingChart';
import ProjectCard, { SECTOR_CODES } from '../components/ProjectCard';
import { openExternal } from '../lib';
import { useLang } from '../i18n';
import {
  HbButton, HbCover, HbFacts, HbFundTable, HbNote, HbPill,
  HbProfileRows, HbSheet, HbSourceLinks, HbTabs,
} from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 项目详情（2026-12-02 · 按附件《72项目对齐》重做）
//
// 结构照附件：detailbar（返回 / 状态）→ 海报 → 赛道 + 大标题 + 两个标签
// → 五段页签（概览 / 分析 / 资讯 / 路演 / 咨询）→ 底部固定操作条（关注 / 对比 / 项目咨询）。
//
// 与上一版的区别不是「加了几块」，而是**取消了两个自作主张的裁剪**：
// 1. 事实格不再只排有值的项——附件对 8 项一律占位，空的就空着（业务按格子对照）；
// 2. 概览不再只到「融资历史」为止——融资曲线、关注后续机会、相关项目都是附件的一部分。
//
// 数据口径沿用 10-22：项目是投研档案 + 咨询由头，不是申购标的。附件第 5 段叫「申購」，
// 这里保留「咨询」页签并把信息结构补齐（份额状态 / 费用结构 / 咨询入口），
// 但文案不出现「申购」「募集」——项目层 SPV 申购属二期，线上不设入口。

// 没有「路演」页签：项目档案与路演不是一一对应关系（一场路演可以讲多个项目，
// 一份档案也可能从没做过路演）。72 条档案的路演段里宣讲时间 / 嘉宾 / 地点全空、
// 回放与材料都只有「申请查看」，等于一排空壳（2026-12-02 反馈后撤掉）。
const TABS = [
  { key: 'overview', label: '概览' },
  { key: 'research', label: '分析' },
  { key: 'docs', label: '资讯' },
  { key: 'consult', label: '咨询' },
];

const CURRENCY_NAME = {
  USD: { zh: '美元', en: 'US dollars' },
  CNY: { zh: '人民幣', en: 'renminbi' },
  HKD: { zh: '港元', en: 'Hong Kong dollars' },
  EUR: { zh: '歐元', en: 'euros' },
};

// 融资表的金额单位：附件数据以「十億美元」记（值 122 = 1,220 億 = US$122bn）
function fundNumber(value, qualifier, lang) {
  if (value == null) return '';
  const prefix = qualifier === 'approximate' ? (lang === 'en' ? '≈' : '約 ') : qualifier === 'lowerBound' ? (lang === 'en' ? '>' : '逾 ') : '';
  if (lang === 'en') {
    const n = value >= 1000 ? `${(value / 1000).toFixed(1)}tn` : `${Number(value.toFixed(2))}bn`;
    return `${prefix}${n}`;
  }
  const n = value >= 1000 ? `${(value / 100).toFixed(1)} 萬億` : `${Number((value * 10).toFixed(1))} 億`;
  return `${prefix}${n}`;
}

// 意向只有三档：用户能得到的都是「客户经理跟进」，没有「转给项目团队」这条路
const INTEREST_TYPES = ['后续融资机会', '后续路演', '深入了解项目'];

const MATERIAL_TYPES = [
  { type: 'bp', label: '商业计划书 · BP' },
  { type: 'minutes', label: '会议纪要' },
  { type: 'finance', label: '财务资料' },
];

export default function ProjectDetail({ id, navigate, goBack, setToast, isLoggedIn = true }) {
  const { t, lang } = useLang();
  // 资格门（2026-12-02）：资料申请与「分析」页两段共用同一份状态判定
  const gate = usePiGate(!isLoggedIn);
  const [tab, setTab] = useState('overview');
  const [showManager, setShowManager] = useState(false);
  const [interestOpen, setInterestOpen] = useState(false);
  const [interestType, setInterestType] = useState(INTEREST_TYPES[0]);
  const [questionOpen, setQuestionOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [requestType, setRequestType] = useState(null);
  const [requestNote, setRequestNote] = useState('');
  // 线上认购（2026-12-05）：金额、签名、交易密码、提交中与错误
  const [signOpen, setSignOpen] = useState(false);
  const [signAmount, setSignAmount] = useState('');
  const [signature, setSignature] = useState(null);
  const [tradePin, setTradePinValue] = useState('');
  const [signError, setSignError] = useState('');
  const [orderBusy, setOrderBusy] = useState(false);
  // 适当性复核（2026-12-05）：错配时提交理由、等 RO 审核；协议全文查看
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewReason, setReviewReason] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [agreementOpen, setAgreementOpen] = useState(false);
  // 游客态（2026-12-02）：收藏 / 对比都属于用户，未登录一律按空处理
  const [saved, setSaved] = useState(() => isLoggedIn && isProjectFavorite(id));
  const [compared, setCompared] = useState(() => isLoggedIn && isCompared(id));
  const [wideLogo, setWideLogo] = useState(false);
  const [, setTick] = useState(0);

  // 浏览记录（2026-12-02）：打开详情即记一条，供「我的 → 浏览记录」回看。
  // 依赖只有 id：同一条档案内切页签/改关注不应重复写盘（recordProjectView 自身也去重）。
  useEffect(() => {
    recordProjectView(id);
  }, [id]);

  const project = getLiveProjectById(id);
  if (!project) {
    return (
      <div className="hb-app">
        <div className="hb-detailbar">
          <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
            <ArrowLeft size={20} />
          </button>
        </div>
        <div className="hb-page">
          <p className="hb-p">{t('项目未找到')}</p>
        </div>
      </div>
    );
  }

  const d = project.dossier || {};
  const L = (v) => contentText(v, lang);
  const name = projectTitle(project, lang);
  // 标签位表达「這檔現在是什麼狀態」，取值跟資料走——写死「歷史項目」的话，
  // 将来放进一条未开始的项目也照样显示成历史（2026-12-02 反馈）。
  const statusTag = d.roadshowStatus === '已結束' ? t('已结束')
    : d.roadshowStatus === '進行中' ? t('进行中')
      : t('未开始');
  const statusTone = d.roadshowStatus === '已結束' ? 'plain'
    : d.roadshowStatus === '進行中' ? 'warn'
      : 'gold';
  const logo = projectLogos[project.id];
  // 游客态不读 currentUser 派生的用户数据（2026-12-03）：模块单例默认是 u1，
  // 不守会把演示账户的认购档位 / 意向 / 资料申请当成游客自己的
  // （与「我的」页游客分支整页 early return 同源，这里不能整页返回——内容是公开的）。
  const myInvestorNo = isLoggedIn ? getInvestorNo(currentUser.id) : null;
  const mySub = isLoggedIn
    ? subscriptions.find((s) => s.projectId === id && s.investorNo === myInvestorNo)
    : null;
  // 我的提问（2026-12-03）：后台回复后，客户在同一个咨询页看到答案，提交不再是黑洞。
  const myQuestions = isLoggedIn
    ? projectQuestions
      .filter((q) => q.userId === currentUser.id && q.projectId === id)
      .slice()
      .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    : [];
  // 同一份文件在每段后面都挂一遍 = 同一行字在页面上出现五次（2026-12-02 反馈）。
  // 来源仍然要能点回原文，所以按 url 去重后，在每段末尾统一列一次。
  const dedupeLinks = (lists) => {
    const seen = new Set();
    const out = [];
    lists.forEach((list) => (list || []).forEach((x) => {
      if (!x?.url || seen.has(x.url)) return;
      seen.add(x.url);
      out.push({ label: L(x.label) || t('来源'), url: x.url });
    }));
    return out;
  };
  const ovSources = dedupeLinks(Object.values(d.overviewSources || {}));
  const researchSources = dedupeLinks([
    d.businessSources, d.financialSources, d.pastDealSources, d.riskSources,
  ]);

  // 游客不查意向：getInterest 默认读 currentUser（u1），会把别人的意向当成游客的
  const interest = isLoggedIn ? getInterest(project.id) : null;
  // 旧快照可能存着「与项目团队沟通」——平台没有把用户接到项目团队的通道，统一按新口径显示
  const interestLabel = interest
    ? (INTEREST_TYPES.includes(interest.type) ? interest.type : INTEREST_TYPES[2])
    : null;
  const compareItems = isLoggedIn ? getCompareProjects() : [];
  const code = SECTOR_CODES[project.sector] || 'PROJECT ARCHIVE';

  // 事实格：附件对 8 个候选字段**过滤掉空值**（p2 只出 6 格），路演段那 5 格才是留空。
  // 我们的「上市计划 / 投资阶段」多数为空，所以这里必须过滤，否则拼出一排空格子。
  const factItems = [
    { label: t('项目赛道'), value: t(project.sector) },
    { label: t('投资阶段'), value: L(d.deal?.stage) },
    { label: t('上市计划（如有）'), value: L(d.listingPlan) },
    { label: t('地区'), value: L(d.region) },
    { label: t('成立时间'), value: L(d.founded) },
    { label: t('法定主体'), value: L(d.entity) },
    { label: t('股票代码'), value: L(d.listing) },
  ].filter((it) => it.value);

  const fundRows = (d.funding || []).map((r) => ({
    round: (
      <>
        {L(r.round)}
        {r.leadInvestors ? <small>{`${t('领投')} ${L(r.leadInvestors)}`}</small> : null}
        {r.investors ? <small>{`${r.leadInvestors ? t('参投') : t('投资方')} ${L(r.investors)}`}</small> : null}
        {r.date ? <small>{L(r.date)}</small> : null}
      </>
    ),
    ...(() => {
      const amountMain = r.amount != null
        ? fundNumber(r.amount, r.amountQualifier, lang)
        : (L(r.amountText) || (r.amountNote && !r.valuation ? L(r.amountNote) : ''));
      const amountSub = amountMain === L(r.amountNote) ? '' : L(r.amountNote);
      const valMain = r.valuation != null
        ? fundNumber(r.valuation, r.valuationQualifier, lang)
        : L(r.valuationText);
      const valSub = r.valuationNote ? L(r.valuationNote) : '';
      return {
        figures: (
          <>
            {amountMain || (!valMain && amountSub) ? <span>{amountMain || amountSub}</span> : null}
            {valMain ? (
              <small className="hb-fundtable-valuation">{`${t('估值')} ${valMain}`}</small>
            ) : null}
          </>
        ),
        // 补充说明（「約 2.5 億美元 · 每筆 Form D 按首銷日期」）在 129px 宽的右列里要折三行，
        // 左侧却有半列空白——改成整行一条注（2026-12-02 反馈）。
        figuresNote: [amountMain ? amountSub : '', valSub].filter(Boolean).join(' · '),
      };
    })(),
  }));

  const related = getLiveProjects()
    .filter((p) => p.sector === project.sector && p.id !== project.id)
    .slice(0, 4);

  const allocation = d.allocation || null;
  const allocStatus = allocation?.status;
  const allocLabel = allocStatus === 'available' ? t('有可供份额') : allocStatus === 'unavailable' ? t('暂无可供份额') : t('库存待确认');
  const allocTone = allocStatus === 'available' ? 'ok' : 'plain';

  // ── 线上认购（2026-12-05）───────────────────────────────────────────────
  // offering 是独立的「开放认购」事件（data.js projectOfferings），不写进 projects，
  // 所以 72 条档案的发布指纹不受影响。
  const offering = getProjectOffering(id);
  const offeringOpen = offering?.status === 'open';
  const offeringWait = offering?.status === 'wait';
  // 游客不读订单与余额：currentUser 是模块单例（默认 u1），不守会把演示账户的订单当成游客的
  // 订单卡显示「最近一笔订单」，含已确权 / 已退款 / 已撤销——
  // 只显示进行中的话，确权后卡片连同「查看单据」一起消失，用户拿不到凭证。
  // 仍然用 activeOrder 判断「是否已有进行中订单」，两个语义分开。
  const activeOrder = isLoggedIn ? getActiveProjectOrder(id) : null;
  const latestOrder = isLoggedIn ? (getProjectOrders().find((o) => o.projectId === id) || null) : null;
  const pinState = isLoggedIn ? getTradePinState() : { set: false };
  const availableForOffering = offering && isLoggedIn
    ? getAvailableBalance(offering.currency)
    : 0;
  const ccySymbol = offering?.currency === 'USD' ? '$' : offering?.currency === 'CNY' ? '¥' : 'HK$';
  // 适当性门（2026-12-05）：未测评不能认购；等级错配需 RO 复核通过，未通过不冻结资金。
  // 与数据层 submitProjectOrder 的校验同源（页面拦一次、提交再兜底一次）。
  const suitability = offering && isLoggedIn ? getSuitability({ riskLevel: offering.riskLevel }) : null;
  const myReview = isLoggedIn && offering ? getMySuitabilityReview(id) : null;
  const riskMissing = suitability?.state === 'missing';
  const riskMismatch = suitability?.state === 'mismatch';
  const reviewPending = myReview?.status === 'pending';
  const reviewApproved = myReview?.status === 'approved';
  const riskBlocked = riskMissing || (riskMismatch && !reviewApproved);
  // 页签名称跟状态走：开放 → 认购；额度已满 → 额度意向；无 offering → 咨询（档案态的旧口径）
  const consultTabLabel = offeringOpen ? '认购' : offeringWait ? '额度意向' : '咨询';
  // 顶栏状态是可行动性信息：开放认购时「已结束」会与页面动作矛盾，按 offering 覆盖
  const effectiveStatusTag = offeringOpen ? t('可认购') : offeringWait ? t('额度已满') : statusTag;
  const effectiveStatusTone = offeringOpen ? 'gold' : offeringWait ? 'warn' : statusTone;
  const ORDER_STEPS = ['已签约', '资金冻结', '待定价确权', '持仓生效'];
  const orderStep = (o) => (
    o.status === 'confirmed' ? 4 : o.status === 'pending_confirm' ? 3 : o.status === 'frozen' ? 2 : 1
  );
  const orderStatusLabel = (o) => ({
    pending_confirm: t('待定价确权'),
    confirmed: t('已确权'),
    refunded: t('未获配 · 已退款'),
    cancelled: t('已撤销'),
  }[o.status] || t('处理中'));

  const openSign = () => {
    const amt = Number(signAmount || offering?.minAmount || 0);
    if (!amt || amt < offering.minAmount) { setToast?.(t('认购金额不能低于起投金额')); return; }
    if (offering.increment && amt % offering.increment !== 0) { setToast?.(t('认购金额须为递增单位的整数倍')); return; }
    if (availableForOffering < amt) { setToast?.(t('可用余额不足')); return; }
    setSignError('');
    setSignature(null);
    setTradePinValue('');
    setSignOpen(true);
  };
  const closeSign = () => {
    setSignOpen(false);
    setSignError('');
    setSignature(null);
    setTradePinValue('');
  };
  const doSubmitOrder = () => {
    const amt = Number(signAmount || offering.minAmount);
    if (!amt || amt < offering.minAmount) { setSignError(t('认购金额不能低于起投金额')); return; }
    if (offering.increment && amt % offering.increment !== 0) { setSignError(t('认购金额须为递增单位的整数倍')); return; }
    if (!signature) { setSignError(t('请先完成手写签名')); return; }
    if (String(tradePin).length !== 6) { setSignError(t('请输入 6 位交易密码')); return; }
    if (availableForOffering < amt) { setSignError(t('可用余额不足')); return; }
    const res = submitProjectOrder({ projectId: id, amount: amt, signature, pin: tradePin });
    if (!res.ok) { setSignError(res.error); return; }
    closeSign();
    setToast?.(t('已提交认购，等待定价确权'));
    setTick((n) => n + 1);
  };
  const onConfirmOrder = (orderId) => {
    if (orderBusy) return;
    setOrderBusy(true);
    const res = confirmProjectOrder(orderId);
    setOrderBusy(false);
    if (!res.ok) { setToast?.(res.error); return; }
    setToast?.(t('已确权，份额已计入持仓'));
    setTick((n) => n + 1);
  };
  const onRefundOrder = (orderId) => {
    if (orderBusy) return;
    setOrderBusy(true);
    const res = refundProjectOrder(orderId);
    setOrderBusy(false);
    if (!res.ok) { setToast?.(res.error); return; }
    setToast?.(t('已标记未获配，额度已解冻'));
    setTick((n) => n + 1);
  };
  const onCancelOrder = (orderId) => {
    if (orderBusy) return;
    setOrderBusy(true);
    const res = cancelProjectOrder(orderId);
    setOrderBusy(false);
    if (!res.ok) { setToast?.(res.error); return; }
    setToast?.(t('已撤销认购'));
    setTick((n) => n + 1);
  };

  const submitReview = () => {
    const res = submitSuitabilityReview({
      projectId: id,
      amount: Number(signAmount || offering?.minAmount || 0),
      reason: reviewReason,
    });
    if (!res.ok) { setReviewError(res.error); return; }
    setReviewOpen(false);
    setReviewReason('');
    setReviewError('');
    setToast?.(t('已提交适当性复核，等待 RO 审核'));
    setTick((n) => n + 1);
  };

  // 订单卡：进行中与已结束共用一套，区别在动作区（只有待确权能撤销/确权/退款）
  const OrderCard = ({ order, compact = false }) => {
    const step = orderStep(order);
    return (
      <div className="hb-order">
        <div className="hb-order-head">
          <span className="hb-order-id">{order.id}</span>
          <HbPill tone={order.status === 'confirmed' ? 'ok' : order.status === 'cancelled' || order.status === 'refunded' ? 'plain' : 'gold'}>
            {orderStatusLabel(order)}
          </HbPill>
        </div>
        <div className="hb-order-meta">{order.signedAt} · {ccySymbol}{formatExactAmount(order.amount)}</div>
        {!compact ? (
          <>
            <div className="hb-osteps" aria-hidden="true">
              {ORDER_STEPS.map((s, i) => (
                <div key={s} className={`hb-ostep${i + 1 < step ? ' is-done' : i + 1 === step ? ' is-now' : ''}`}>
                  <div className="hb-ostep-bar" />
                  <span className="hb-ostep-txt">{t(s)}</span>
                </div>
              ))}
            </div>
            {order.status === 'pending_confirm' ? (
              <div className="hb-order-actions">
                <button type="button" className="hb-order-act" onClick={() => navigate(`#subscription-doc/${order.id}`)}>{t('查看单据 ›')}</button>
                <button type="button" className="hb-order-act" onClick={() => onCancelOrder(order.id)}>{t('撤销认购')}</button>
                <button type="button" className="hb-order-act" onClick={() => onRefundOrder(order.id)}>{t('标记未获配')}</button>
                <button type="button" className="hb-order-act is-primary" onClick={() => onConfirmOrder(order.id)}>{t('确权生效')}</button>
              </div>
            ) : (
              <div className="hb-order-actions">
                <button type="button" className="hb-order-act" onClick={() => navigate(`#subscription-doc/${order.id}`)}>{t('查看单据 ›')}</button>
              </div>
            )}
          </>
        ) : null}
      </div>
    );
  };

  const currencyName = (CURRENCY_NAME[d.funding?.[0]?.currency] || CURRENCY_NAME.USD)[lang === 'en' ? 'en' : 'zh'];

  const onSave = () => {
    const next = toggleProjectFavorite(project.id);
    setSaved(next);
    setToast?.(next ? t('已加入关注') : t('已取消关注'));
    setTick((n) => n + 1);
  };

  const onCompare = () => {
    const res = toggleCompare(project.id);
    if (res.full) {
      setToast?.(t('最多对比 3 个项目'));
      return;
    }
    setCompared(res.state);
    setToast?.(res.state ? t('已加入对比') : t('已移出对比'));
    setTick((n) => n + 1);
  };

  const submitInterest = () => {
    addInterest(project.id, interestType);
    setInterestOpen(false);
    setToast?.(t('已登记关注意向'));
    setTick((n) => n + 1);
  };

  const submitQuestion = () => {
    const rec = addProjectQuestion(project.id, question);
    if (!rec) return;
    setQuestion('');
    setQuestionOpen(false);
    setToast?.(t('已提交，客户经理将尽快与您联络'));
    setTick((n) => n + 1);
  };

  const submitRequest = () => {
    addMaterialRequest(project.id, requestType, requestNote);
    setRequestNote('');
    setRequestType(null);
    setToast?.(t('已提交资料申请'));
    setTick((n) => n + 1);
  };

  // 材料行：附件用「DOC / WEB 徽标 + 名称 + 申请查看 / 查看」
  const MaterialRow = ({ type, label, sub, kind = 'DOC' }) => {
    // 游客不查申请状态：getMaterialRequest 默认读 currentUser（u1），
    // 否则游客会在 p3/p10 看到「已申请」——那是演示账户申请的
    const req = isLoggedIn ? getMaterialRequest(project.id, type) : null;
    return (
      <div className="hb-material">
        <span className="hb-material-kind" aria-hidden="true">{kind}</span>
        <span className="hb-material-main">
          <strong>{label}</strong>
          {sub ? <small>{sub}</small> : null}
        </span>
        {req ? (
          <span className="hb-material-state">{t('已申请')}</span>
        ) : gate.locked ? (
          // 未认证不进申请层：申请会直接落进客户经理队列，先引导认证，
          // 否则客户经理要为一堆不合格申请逐个回绝（2026-12-02）。
          <button type="button" className="hb-material-act" onClick={() => navigate(gate.target)}>
            {t('完成 PI 认证后可申请')}
          </button>
        ) : (
          <button type="button" className="hb-material-act" onClick={() => setRequestType(type)}>
            {t('申请查看')}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className={`hb-app hb-app--detail${tab === 'consult' ? ' hb-app--detail--bare' : ''}`}>
      <div className="hb-detailbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
          <ArrowLeft size={20} />
        </button>
        {/* 2026-12-03：品牌行「HIGHBLOCK / PROJECT」删除——品牌行统一退场，
            这一层只留返回与状态，位置感由封面大标题承担。 */}
        {/* 状态进吸顶顶栏：它回答「现在还能不能行动」，必须一直在（与路演详情同构） */}
        <div className="hb-pills">
          <HbPill tone={effectiveStatusTone}>{effectiveStatusTag}</HbPill>
        </div>
      </div>

      <div className="hb-poster">
        <HbCover
          large
          image={project.coverImage || undefined}
          topRight={project.coverIsSector ? <small className="hb-cover-note">{t('赛道示意')}</small> : null}
          name={name}
          foot={<span>{code}</span>}
        />
        {logo ? (
          <span className={`hb-brandchip hb-brandchip--poster${wideLogo ? ' is-word' : ''}`} aria-hidden="true">
            <img
              src={logo}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={(ev) => {
                const { naturalWidth: w, naturalHeight: h } = ev.currentTarget;
                if (w && h && w / h > 1.9) setWideLogo(true);
              }}
            />
          </span>
        ) : null}
      </div>

      <div className="hb-page hb-page--detail">
        <h1 className="hb-detail-h1">{name}</h1>
        {/* 标题上方不再放赛道：同一页里赛道已经出现两次（海报的 ARTIFICIAL INTELLIGENCE
            与事实格的「項目賽道」），第三遍只会把标题和大标题拆开（2026-12-02 反馈）。 */}

        {/* 这句话不能撤：搜索、相关项目、分享链接都会直接落到本页，读者不一定经过列表。
            但它是页面的前置声明，不是一块内容——用 3px 金线 + 12px 灰字，读完就走。 */}
        <p className="hb-detail-note">
          {t('过往项目资料仅供参考，不构成任何投资产品的要约、招揽或投资建议。标注“可认购”的项目现正接受认购申请。')}
        </p>

        <HbTabs
          sub
          ariaLabel={name}
          value={tab}
          onChange={setTab}
          items={TABS.map((x) => ({ key: x.key, label: t(x.key === 'consult' ? consultTabLabel : x.label) }))}
        />

        <div className="hb-subblock">
          {tab === 'overview' ? (
            <>
              {lang === 'en' && d.intro && !d.intro.en ? (
                <p className="hb-meta-line">{t('本页资料以繁體原文提供')}</p>
              ) : null}

              {L(d.intro) ? (
                <>
                  <h2 className="hb-h2">{t('项目简介')}</h2>
                  <p className="hb-p">{L(d.intro)}</p>
                </>
              ) : null}

              <HbFacts items={factItems} empty="" />

              {L(d.note) ? (
                <>
                  <h2 className="hb-h2">{t('业务方向')}</h2>
                  <p className="hb-p">{L(d.note)}</p>
                </>
              ) : null}

              {L(d.deal?.type) ? (
                <>
                  <h2 className="hb-h2">{t('交易类型')}</h2>
                  <p className="hb-p">{L(d.deal.type)}</p>
                </>
              ) : null}

              {L(d.highlights) ? (
                <>
                  <h2 className="hb-h2">{t('核心看点')}</h2>
                  <p className="hb-p">{L(d.highlights)}</p>
                </>
              ) : null}

              {L(d.team) ? (
                <>
                  <h2 className="hb-h2">{t('创始团队')}</h2>
                  <p className="hb-p">{L(d.team)}</p>
                </>
              ) : null}

              {L(d.products) ? (
                <>
                  <h2 className="hb-h2">{t('产品与核心技术')}</h2>
                  <p className="hb-p">{L(d.products)}</p>
                </>
              ) : null}

              {L(d.progress) ? (
                <>
                  <h2 className="hb-h2">{t('客户与业务进展')}</h2>
                  <p className="hb-p">{L(d.progress)}</p>
                </>
              ) : null}

              {fundRows.length || L(d.fundingSummary) ? (
                <>
                  <h2 className="hb-h2">{t('企业公开融资历史')}</h2>
                  {fundRows.length ? (
                    <>
                      <FundingChart rounds={d.funding} currency={d.funding?.[0]?.currency} />
                      <details className="hb-funding-records">
                        <summary>{t('查看完整融资记录')}</summary>
                        <HbFundTable
                          rows={fundRows}
                          headers={[t('轮次与投资方'), t('金额与估值')]}
                          caption={`${t('按时间顺序，金额与估值以')}${currencyName}${lang === 'en' ? '' : t('计')}`}
                        />
                        {d.fundingNotes?.length ? (
                          <ul className="hb-bullets hb-note-list" style={{ marginTop: 'var(--hb-s3)' }}>
                            {d.fundingNotes.map((n, i) => (
                              <li key={i}>{L(n)}</li>
                            ))}
                          </ul>
                        ) : null}
                      </details>
                    </>
                  ) : (
                    // 附件只在「没有任何融资轮次」时才用这段文字兜底（有轮次就只画图 + 表）。
                    // 上一版无条件把它印在图上，等于凭空多出一段要运营维护的内容（2026-12-02 反馈）。
                    <p className="hb-p">{L(d.fundingSummary)}</p>
                  )}
                </>
              ) : null}

              {ovSources.length ? (
                <div className="hb-srcblock">
                  <span className="hb-srcblock-label">{t('资料来源')}</span>
                  <HbSourceLinks links={ovSources} title={t('资料来源')} />
                </div>
              ) : null}

              <h2 className="hb-h2">{t('关注后续机会')}</h2>
              <HbButton
                block
                variant="outline"
                onClick={() => {
                  if (!isLoggedIn) {
                    navigate(`#login?from=${encodeURIComponent(`#project/${id}`)}`);
                    return;
                  }
                  setInterestOpen(true);
                }}
              >
                {!isLoggedIn ? t('登录后登记意向') : interest ? `${t('已登记关注意向')} · ${t(interestLabel)}` : t('登记关注意向')}
              </HbButton>

              {related.length ? (
                <>
                  <h2 className="hb-h2">{t('相关项目')}</h2>
                  <div className="hb-wall hb-mini-grid">
                    {related.map((p) => (
                      <ProjectCard
                        key={p.id}
                        project={p}
                        navigate={navigate}
                        setToast={setToast}
                        onToggle={() => setTick((n) => n + 1)}
                      />
                    ))}
                  </div>
                </>
              ) : null}
            </>
          ) : null}

          {tab === 'research' ? (
            <>
              <HbNote>{t('分析内容为研究摘要，不构成投资建议或收益承诺')}</HbNote>

              {d.business?.length ? (
                <>
                  <h2 className="hb-h2">{t('商业模式与竞争格局')}</h2>
                  <div className="hb-analysis">
                    {d.business.map((r, i) => (
                      <p key={i}>
                        <strong>{L(r.label)}</strong> {L(r.value)}
                      </p>
                    ))}
                  </div>
                </>
              ) : null}

              {d.financial?.length ? (
                <>
                  <h2 className="hb-h2">{t('核心财务与经营指标')}</h2>
                  {/* 资格内容（2026-12-02）：经营指标是平台研究整理的结论，不是公开可查事实，
                      未认证用户只看得到「有这一段」，看不到数值。风险因素不在此列——遮风险披露
                      等于让用户因被遮而没看到风险，平台责任更大。 */}
                  <PiLock navigate={navigate} locked={!isLoggedIn}>
                    <HbProfileRows
                      items={d.financial.map((r) => ({ label: L(r.label), value: L(r.value), note: L(r.note) }))}
                    />
                    {d.financialNotes?.length ? (
                      <ul className="hb-bullets hb-note-list" style={{ marginTop: 'var(--hb-s3)' }}>
                        {d.financialNotes.map((n, i) => (
                          <li key={i}>{L(n)}</li>
                        ))}
                      </ul>
                    ) : null}
                  </PiLock>
                </>
              ) : null}

              {d.pastDeal?.length ? (
                <>
                  <h2 className="hb-h2">{t('历史项目交易信息')}</h2>
                  {/* 历史交易容易被读成业绩暗示，与竞品遮「收益率」同一性质 */}
                  <PiLock navigate={navigate} locked={!isLoggedIn}>
                    <HbProfileRows
                      items={d.pastDeal.map((r) => ({ label: L(r.label), value: L(r.value), note: L(r.note) }))}
                    />
                  </PiLock>
                </>
              ) : null}

              {d.risks?.length ? (
                <>
                  <h2 className="hb-h2">{t('风险因素')}</h2>
                  <div className="hb-analysis">
                    {d.risks.map((r, i) => (
                      <p key={i}>
                        <strong>{L(r.label)}</strong> {L(r.value)}
                      </p>
                    ))}
                  </div>
                </>
              ) : null}

              {researchSources.length ? (
                <div className="hb-srcblock">
                  <span className="hb-srcblock-label">{t('资料来源')}</span>
                  <HbSourceLinks links={researchSources} title={t('资料来源')} />
                </div>
              ) : null}
            </>
          ) : null}

          {tab === 'docs' ? (
            <>
              <HbNote>{t('尽调材料需经客户经理确认后提供，页面仅陈列目录')}</HbNote>

              {/* 一张清单装完所有「要申请才能看的文件」：原来项目资料 / 公开资料 /
                  补充资料 三个标题把一个列表切成三段，最后一段只有一行。 */}
              <h2 className="hb-h2">{t('项目资料')}</h2>
              {MATERIAL_TYPES.map((m) => (
                <MaterialRow key={m.type} type={m.type} label={t(m.label)} />
              ))}
              <MaterialRow type="research" label={t('HighBlock 研究报告')} />
              <MaterialRow type="other" label={t('其他项目文件')} />

              <h2 className="hb-h2">{t('公开资料')}</h2>
              {d.sources?.length ? (
                <div className="hb-docs">
                  {d.sources.map((src, i) => (
                    <button
                      key={i}
                      type="button"
                      className="hb-docrow"
                      onClick={() => openExternal(src.url)}
                    >
                      <FileText size={16} aria-hidden="true" />
                      <span className="hb-docrow-label">{L(src.label) || t('公开资料')}</span>
                      <ExternalLink size={15} className="hb-docrow-go" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="hb-p">{t('暂无公开资料')}</p>
              )}
            </>
          ) : null}

          {tab === 'consult' ? (
            <>
              {/* 线上认购（2026-12-05）：有 offering 的项目走认购/意向，
                  没有 offering 的档案（72 条里的绝大多数）保留原咨询口径。 */}
              {offering ? (
                <>
                  <h2 className="hb-h2 hb-h2--lead">{t('份额供应')}</h2>
                  <PiLock navigate={navigate} locked={!isLoggedIn}>
                    <div className="hb-ctastatus">
                      <div className="hb-ctastatus-head">
                        <HbPill tone={offeringOpen ? 'ok' : 'gold'}>
                          {offeringOpen ? t('可认购') : t('本轮额度已满')}
                        </HbPill>
                      </div>
                      <p className="hb-small" style={{ margin: '8px 0 0' }}>
                        {offeringOpen
                          ? t('可线上提交认购，签署后资金即时冻结，待管理人定价确权')
                          : t('本轮额度已满，可登记意向，额度释放时优先通知')}
                      </p>
                    </div>
                    <HbProfileRows
                      items={[
                        { label: t('项目类型'), value: t(offering.type) },
                        { label: t('持有结构'), value: t(offering.structure) },
                        { label: t('前端费用'), value: t(offering.entryFee) },
                        { label: t('退出费用'), value: t(offering.exitFee) },
                        { label: t('风险等级'), value: t(offering.riskLevel) },
                      ]}
                    />
                  </PiLock>

                  {/* 三道门与附件一致：未登录只给登录；未认证只给认证；
                      过了两道门才出现金额与签约。 */}
                  {!isLoggedIn ? (
                    <HbButton block onClick={() => navigate(`#login?from=${encodeURIComponent(`#project/${id}`)}`)}>
                      {t('登录后认购')}
                    </HbButton>
                  ) : gate.locked ? (
                    <HbButton block onClick={() => navigate(gate.target)}>
                      {t('完成 PI 认证后可认购')}
                    </HbButton>
                  ) : offeringOpen ? (
                    riskMissing ? (
                      <>
                        <HbNote>{t('认购前需完成风险测评，用于判断产品与您的风险承受能力是否匹配。')}</HbNote>
                        <HbButton block onClick={() => navigate('#risk-assessment')}>{t('去完成风险测评')}</HbButton>
                      </>
                    ) : riskBlocked ? (
                      reviewPending ? (
                        <HbNote>{t('适当性复核审核中（{id}），通过后即可认购。').replace('{id}', myReview.id)}</HbNote>
                      ) : (
                        <>
                          <HbNote>{t('您的风险等级低于本项目评级，需提交适当性复核，由 RO 人工审核；审核期间不冻结资金。')}</HbNote>
                          <label className="hb-field">
                            <span>{t('申请理由')}</span>
                            <textarea
                              rows={3}
                              value={reviewReason}
                              onChange={(e) => setReviewReason(e.target.value)}
                              placeholder={t('可说明投资经验、集中度与风险承受依据')}
                            />
                          </label>
                          {reviewError ? <p className="hb-poffer-error">{reviewError}</p> : null}
                          <HbButton block onClick={submitReview}>{t('提交适当性复核')}</HbButton>
                        </>
                      )
                    ) : (
                    <>
                      <div className="hb-poffer-facts">
                        <div className="hb-poffer-fact">
                          <span className="hb-poffer-fact-k">{t('可用余额')}</span>
                          <span className="hb-poffer-fact-v">{ccySymbol}{formatExactAmount(availableForOffering)}</span>
                        </div>
                        <div className="hb-poffer-fact">
                          <span className="hb-poffer-fact-k">{t('起投金额')}</span>
                          <span className="hb-poffer-fact-v">{ccySymbol}{formatExactAmount(offering.minAmount)}</span>
                        </div>
                        <div className="hb-poffer-fact">
                          <span className="hb-poffer-fact-k">{t('扣款账户')}</span>
                          <span className="hb-poffer-fact-v">{offering.currency === 'USD' ? t('美元账户') : t('港币账户')}</span>
                        </div>
                      </div>
                      <label className="hb-field">
                        <span>{t('认购金额')}</span>
                        <div className="hb-poffer-amt">
                          <input
                            type="number"
                            inputMode="decimal"
                            value={signAmount}
                            onChange={(e) => setSignAmount(e.target.value)}
                            placeholder={String(offering.minAmount)}
                            aria-label={t('认购金额')}
                          />
                          <span>{offering.currency}</span>
                        </div>
                      </label>
                      <p className="hb-poffer-hint">
                        {t('认购金额须为 {n} 的整数倍；签署后资金冻结，未获配将全额退回').replace('{n}', Number(offering.increment).toLocaleString())}
                      </p>
                      {availableForOffering < offering.minAmount ? (
                        <>
                          <p className="hb-poffer-error">{t('可用余额低于起投金额，请先补充入金。')}</p>
                          <HbButton block variant="outline" onClick={() => navigate('#wallet')}>{t('去补充入金')}</HbButton>
                        </>
                      ) : (
                        <div style={{ marginTop: 'var(--hb-s4)' }}>
                          <HbButton block onClick={openSign}>{t('下一步：签署协议并冻结')}</HbButton>
                        </div>
                      )}
                    </>
                    )
                  ) : (
                    <>
                      <p className="hb-p">{t('额度释放时优先通知已登记意向的客户。')}</p>
                      <HbButton block onClick={() => setInterestOpen(true)}>
                        {interest ? t('更新额度意向') : t('登记额度意向')}
                      </HbButton>
                    </>
                  )}

                  {latestOrder ? <OrderCard order={latestOrder} /> : null}
                </>
              ) : null}

              {!offering ? (
              <>
              <h2 className="hb-h2 hb-h2--lead">{t('份额供应')}</h2>
              {/* 资格内容（2026-12-03）：份额供应与费用/持有结构属于产品条款，游客不可见——
                  平台不募集不销售，把这些结构公开摆在游客面前容易被读成招揽。
                  锁定态不渲染 children（真值不进 DOM），不是磨砂遮罩。 */}
              <PiLock navigate={navigate} locked={!isLoggedIn}>
                <div className="hb-ctastatus">
                  <div className="hb-ctastatus-head">
                    <HbPill tone={allocTone}>{allocLabel}</HbPill>
                  </div>
                  <p className="hb-small" style={{ margin: '8px 0 0' }}>
                    {allocStatus === 'available'
                      ? t('目前有份额可供查询，费率与结构以下列为准')
                      : allocStatus === 'unavailable'
                        ? t('可联系客户经理询问后续供应')
                        : t('尚未收到本项目的份额确认，可联系客户经理查询')}
                  </p>
                </div>

                {/* 库存待确认 / 暂无可供份额：结构与有库存时完全一样，缺的值写「待确认」。
                    原来换成一块「预览有库存时的样式（虚构示例）」，等于给用户看别人家的数据。 */}
                <HbProfileRows
                  items={[
                    { label: t('项目类型'), value: L(allocation?.type) || t('待确认') },
                    { label: t('持有结构'), value: L(allocation?.structure) || t('待确认') },
                    { label: t('前端费用'), value: L(allocation?.entryFee) || t('待确认') },
                    { label: t('退出费用'), value: L(allocation?.exitFee) || t('待确认') },
                  ]}
                />
              </PiLock>

              {isLoggedIn ? (
                <>
                  <h2 className="hb-h2">{t('与客户经理沟通')}</h2>
                  <p className="hb-p">{t('可透过您的客户经理索取资料，或咨询相关的持有结构与合作方式。')}</p>
                  <HbButton block onClick={() => setShowManager(true)}>
                    {t('联系专属客户经理')}
                  </HbButton>
                </>
              ) : (
                /* 游客态（2026-12-03）：这一页只留一个动作——留资（#consult/p1）。
                   不保留「与客户经理沟通」标题：标题与按钮说的是同一件事，写两遍只是噪音；
                   也不给「联系专属客户经理」——那个弹层读的是 currentUser.accountManager，
                   游客会看到演示账户 u1 的经理姓名与电话。 */
                <HbButton block onClick={() => navigate(`#consult/${id}`)}>
                  {t('咨询此项目')}
                </HbButton>
              )}

              {isLoggedIn && myQuestions.length > 0 ? (
                <section className="hb-myquestions">
                  <h2 className="hb-h2">{t('我的提问')}</h2>
                  {myQuestions.map((q) => (
                    <div className="hb-myquestion" key={q.id}>
                      <p className="hb-myquestion-q">{q.text}</p>
                      <span className="hb-myquestion-meta">
                        {q.at} · {q.status === 'replied' ? t('已回复') : t('待回复')}
                      </span>
                      {q.reply ? (
                        <div className="hb-myquestion-a">
                          <strong>{t('客户经理回复')}</strong>
                          <p>{q.reply}</p>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </section>
              ) : null}

              {mySub ? (
                <div className="hb-ctastatus" style={{ marginTop: 'var(--hb-s4)' }}>
                  <div className="hb-ctastatus-head">
                    <Check size={16} aria-hidden="true" />
                    <strong>
                      {mySub.status === 'signed' || mySub.status === 'allocated'
                        ? t('已完成')
                        : mySub.status === 'unallocated'
                          ? t('本次提交暂无进一步安排')
                          : t('文件已提交')}
                    </strong>
                  </div>
                  <div className="hb-ctastatus-meta">
                    <span>{t('意向档位')}</span>
                    <strong>{(mySub.amount || 0) > 0 ? `HK$ ${(mySub.amount || 0).toLocaleString()}` : t('无意向')}</strong>
                  </div>
                  <p className="hb-small" style={{ margin: '8px 0 0' }}>
                    {mySub.status === 'unallocated'
                      ? t('如有进一步意向，请联系您的专属客户经理')
                      : mySub.status === 'allocated' || mySub.status === 'signed'
                        ? t('客户经理将与您联系')
                        : t('等待客户经理跟进')}
                  </p>
                </div>
              ) : null}

              {mySub ? (
                <div style={{ marginTop: 'var(--hb-s3)' }}>
                  <HbButton block variant="outline" onClick={() => navigate(`#my-subscription/${mySub.id}`)}>
                    {t('查看咨询记录 ›')}
                  </HbButton>
                </div>
              ) : null}
              </>
              ) : null}

            </>
          ) : null}
        </div>

      </div>

      {/* 底部固定操作条：附件把「关注 / 对比 / 项目咨询」摆在同一行，
          详情页够长时不固定的话，读到「相关项目」就得回滚三屏才能收藏。
          「咨询」页签不收：那一页自己就是动作区（份额状态 + 与客户经理沟通），
          底部再来一个「项目咨询」是同一个动作的第二个入口（2026-12-02 反馈）。 */}
      {tab !== 'consult' ? (
      isLoggedIn ? (
      <div className="hb-dactbar">
        <button
          type="button"
          className={`hb-dact hb-dact--icon${saved ? ' is-on' : ''}`}
          aria-pressed={saved}
          aria-label={saved ? t('取消关注') : t('关注项目')}
          onClick={onSave}
        >
          <Star size={18} strokeWidth={1.9} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
        <button type="button" className={`hb-dact${compared ? ' is-on' : ''}`} aria-pressed={compared} onClick={onCompare}>
          {compared ? t('已选对比') : t('对比')}
        </button>
        <button type="button" className="hb-dact hb-dact--primary" onClick={() => setQuestionOpen(true)}>
          {t('项目咨询')}
        </button>
      </div>
      ) : (
      /* 游客态（2026-12-02 标注）：只留一枚深色主按钮——灰掉的两个动作既不能点、
         也不提供出路，留着只是占位。按钮撑满整条。
         2026-12-03 改：不再跳登录墙，直接进留资页并带上本项目（#consult/p1）。
         原先页头「立即諮詢」免身份、这里却要账号，同一个「咨询」意图两条路；
         线索带 projectId，客户经理回电第一句就能对上问的是哪个项目。 */
      <div className="hb-dactbar">
        <button
          type="button"
          className="hb-dact hb-dact--primary"
          style={{ flex: 1 }}
          onClick={() => navigate(`#consult/${id}`)}
        >
          {t('咨询此项目')}
        </button>
      </div>
      )
      ) : null}

      {isLoggedIn && compareItems.length && tab !== 'consult' ? (
        <div className="hb-ctray">
          <span className="hb-ctray-text">
            {t('已选')} {compareItems.length} {t('个对比')}
          </span>
          <button type="button" className="hb-ctray-act" onClick={() => navigate('#compare')}>{t('查看对比')}</button>
        </div>
      ) : null}

      {/* 客户经理弹层只在登录态挂载（2026-12-03）：AccountManager 读的是
          currentUser.accountManager，游客打开会看到演示账户 u1 的姓名与电话。 */}
      {isLoggedIn && (
        <HbSheet open={showManager} title={t('您的专属客户经理')} onClose={() => setShowManager(false)}>
          <p className="hb-p">{t('关于本项目的任何疑问，可直接联系您的客户经理')}</p>
          <AccountManager onEscalate={() => navigate('#support')} />
        </HbSheet>
      )}

      <HbSheet open={interestOpen} title={t('登记关注意向')} onClose={() => setInterestOpen(false)}>
        <p className="hb-p">{name}</p>
        <div className="hb-choices">
          {INTEREST_TYPES.map((x) => (
            <label key={x} className={`hb-choice${interestType === x ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="interest"
                value={x}
                checked={interestType === x}
                onChange={() => setInterestType(x)}
              />
              <span>{t(x)}</span>
            </label>
          ))}
        </div>
        <HbButton block onClick={submitInterest}>{interest ? t('更新意向') : t('确认意向')}</HbButton>
      </HbSheet>

      <HbSheet open={questionOpen} title={t('项目咨询')} onClose={() => setQuestionOpen(false)}>
        <p className="hb-p">{name}</p>
        <label className="hb-field">
          <span>{t('您希望了解什么？')}</span>
          <textarea
            rows={4}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={t('请输入您的问题')}
          />
        </label>
        <p className="hb-small" style={{ margin: '0 0 var(--hb-s3)' }}>
          {t('提交后由您的客户经理尽快与您联络')}
        </p>
        <HbButton block onClick={submitQuestion}>{t('提交问题')}</HbButton>
      </HbSheet>

      <HbSheet
        open={!!requestType}
        title={t('申请查看资料')}
        onClose={() => { setRequestType(null); setRequestNote(''); }}
      >
        <p className="hb-p">{name}</p>
        <label className="hb-field">
          <span>{t('申请用途')}</span>
          <textarea
            rows={3}
            value={requestNote}
            onChange={(e) => setRequestNote(e.target.value)}
            placeholder={t('请输入')}
          />
        </label>
        <HbButton block onClick={submitRequest}>{t('提交申请')}</HbButton>
      </HbSheet>

      {/* 电子签约（2026-12-05 · 照附件）：协议摘要 → 手写签名 → 6 位交易密码 →
          确认冻结。签名与密码缺一不可，提交前逐项校验。 */}
      <HbSheet open={signOpen} title={t('电子签约')} onClose={closeSign}>
        <div className="hb-ctastatus" style={{ margin: '0 0 var(--hb-s4)' }}>
          <div className="hb-ctastatus-head">
            <strong>{name}</strong>
          </div>
          <div className="hb-order-row">
            <span>{t('认购金额')}</span>
            <strong>{ccySymbol}{formatExactAmount(Number(signAmount || offering?.minAmount || 0))}</strong>
          </div>
          <div className="hb-order-row">
            <span>{t('份额类别')}</span>
            <strong>{t(offering?.shareClass || 'SPV 份额')}</strong>
          </div>
          <div className="hb-order-row">
            <span>{t('扣款方式')}</span>
            <strong>{t('可用余额即时冻结')}</strong>
          </div>
          <div className="hb-order-row">
            <span>{t('签署人')}</span>
            <strong>{currentUser.name}</strong>
          </div>
        </div>

        <div style={{ margin: '0 0 var(--hb-s4)' }}>
          <button type="button" className="hb-order-act is-primary" onClick={() => setAgreementOpen(true)}>
            {t('查看认购协议 ›')}
          </button>
        </div>

        <SignaturePad onChange={setSignature} />

        <label className="hb-field" style={{ marginTop: 'var(--hb-s4)' }}>
          <span>{t('6 位交易密码')}</span>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={tradePin}
            onChange={(e) => setTradePinValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder={t('请输入交易密码')}
            aria-label={t('6 位交易密码')}
          />
        </label>
        {!pinState.set ? (
          <p className="hb-poffer-hint">{t('首次使用默认交易密码 123456，可在安全中心修改')}</p>
        ) : null}
        {signError ? <p className="hb-poffer-error">{signError}</p> : null}

        <div style={{ marginTop: 'var(--hb-s4)' }}>
          <HbButton block onClick={doSubmitOrder}>{t('确认签署并冻结')}</HbButton>
        </div>
      </HbSheet>

      <HbSheet open={agreementOpen} title={t('认购协议')} onClose={() => setAgreementOpen(false)}>
        <p className="hb-p">{name} · {t('版本')} v1.0</p>
        <ul className="hb-bullets hb-note-list">
          <li>{t('认购标的：本项目 SPV 份额，认购金额以本页确认为准。')}</li>
          <li>{t('资金处理：签署后从可用余额冻结，管理人定价确权后扣款；未获配全额退回。')}</li>
          <li>{t('费用：按项目条款收取前端费用，退出费用以条款为准。')}</li>
          <li>{t('风险：项目投资可能损失全部本金，不保证收益或退出安排。')}</li>
          <li>{t('适当性：风险等级错配时须经 RO 人工复核通过后方可认购。')}</li>
        </ul>
        <p className="hb-small" style={{ margin: '0 0 var(--hb-s4)' }}>
          {t('本页为协议要点摘要，正式认购以签署的协议全文为准。')}
        </p>
        <HbButton block onClick={() => setAgreementOpen(false)}>{t('知道了')}</HbButton>
      </HbSheet>

    </div>
  );
}
