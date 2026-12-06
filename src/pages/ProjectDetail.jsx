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
  suitabilityReviewValid,
  suitabilityReviewValidUntil,
  PI_STATUS,
  logPiContentView,
} from '../mock/data';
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
// 结构：海报（返回 / 状态覆盖在图上）→ h1 → 前置声明
// → 四段页签（概览 / 分析 / 资讯 / 认购）→ 底部固定操作条（关注 / 对比 / 认购）。
//
// 与上一版的区别不是「加了几块」，而是**取消了两个自作主张的裁剪**：
// 1. 事实格不再只排有值的项——附件对 8 项一律占位，空的就空着（业务按格子对照）；
// 2. 概览不再只到「融资历史」为止——融资曲线、关注后续机会、相关项目都是附件的一部分。
//
// 数据口径：项目是投研档案 + 咨询由头；2026-12-05 起有 offering 的项目走线上认购
// （p2/p9 开放、p4/p10 额度已满），无 offering 的 68 条档案只收「认购意向」。
// 界面统一用「认购」，不出现「申购」「募集」。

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
  // 已确认 PI（含 KYC 通过 + 资格有效）才看到交易层与认购动作。
  // 以 gate 为唯一判据，避免页面各处分别读 PI 状态导致「海报说可认购、按钮却锁着」。
  const piApproved = isLoggedIn && !gate.locked;
  const [tab, setTab] = useState('overview');
  const [interestOpen, setInterestOpen] = useState(false);
  const [interestType, setInterestType] = useState(INTEREST_TYPES[0]);
  const [intentOpen, setIntentOpen] = useState(false);
  const [consultJump, setConsultJump] = useState(0);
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
  // 适当性复核（2026-12-06）：错配走「提示 → 引导」，客户确认后才提交复核；协议全文查看
  const [ackOpen, setAckOpen] = useState(false);
  const [reviewAck, setReviewAck] = useState(false);
  const [reviewReason, setReviewReason] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [riskInfoOpen, setRiskInfoOpen] = useState(false);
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

  // PI 内容访问留痕（2026-12-06）：只记「确实展示了 PI 层」的页面，
  // 同一会话同一项目只记一次（logPiContentView 内部去重）。
  useEffect(() => {
    if (isLoggedIn && !gate.locked) {
      logPiContentView({ contentId: id, contentName: id, section: 'project' });
    }
  }, [id, isLoggedIn, gate.locked]);

  // 底部「认购」切到认购页签后，把滚动位置带到内容顶部。
  // 用 effect 而不是在点击里 rAF：等 React 把新页签内容提交后再量位置。
  useEffect(() => {
    if (!consultJump) return;
    const el = document.querySelector('.hb-app--detail .hb-subblock');
    if (!el) return;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 52, behavior: 'smooth' });
  }, [consultJump]);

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
    ? (interest.type === '认购意向'
      ? '认购意向'
      : (INTEREST_TYPES.includes(interest.type) ? interest.type : INTEREST_TYPES[2]))
    : null;
  const compareItems = isLoggedIn ? getCompareProjects() : [];
  const code = SECTOR_CODES[project.sector] || 'PROJECT ARCHIVE';

  // 事实格：附件对 8 个候选字段**过滤掉空值**（p2 只出 6 格），路演段那 5 格才是留空。
  // 我们的「上市计划 / 投资阶段」多数为空，所以这里必须过滤，否则拼出一排空格子。
  const factItems = [
    { label: t('项目赛道'), value: t(project.sector) },
    // 投资阶段属于交易层（Pre-IPO / 权益转让），非 PI 不展示；
    // 上市计划、法定主体、股票代码属于公开研究事实，保留。
    ...(piApproved ? [{ label: t('投资阶段'), value: L(d.deal?.stage) }] : []),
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
  // 条款四行只列有值的字段（2026-12-06）：此前缺值一律写「待确认」，
  // 72 条档案里 68 条没有 allocation，等于一排「待确认」——
  // 内部还没给定的条款不该以「待确认」出现在客户面前；
  // 缺的字段宁可不出现（来源没记录 ≠ 事实为零）。
  const allocationRows = allocation
    ? [
      { label: t('项目类型'), value: L(allocation.type) },
      { label: t('持有结构'), value: L(allocation.structure) },
      { label: t('前端费用'), value: L(allocation.entryFee) },
      { label: t('退出费用'), value: L(allocation.exitFee) },
    ].filter((row) => row.value)
    : [];
  // 无 offering 的档案（72 条里的绝大多数）目前都没有 allocation 数据：
  // 统一写「暂无可供份额」，不再给「库存待确认 / 联系客户经理」这种半线下口径。
  const allocLabel = allocStatus === 'available' ? t('有可供份额') : t('暂无可供份额');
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
  // 适当性门（2026-12-06）：未测评 / 测评过期不能认购；等级错配需客户确认 + RO 复核通过
  // （通过后 30 天内有效），未通过不冻结资金。与数据层 submitProjectOrder 的校验同源。
  const suitability = offering && isLoggedIn ? getSuitability({ riskLevel: offering.riskLevel }) : null;
  const myReview = isLoggedIn && offering ? getMySuitabilityReview(id) : null;
  const riskMissing = suitability?.state === 'missing';
  const riskExpired = Boolean(suitability?.expired);
  const riskMismatch = suitability?.state === 'mismatch';
  const reviewPending = myReview?.status === 'pending';
  const reviewRejected = myReview?.status === 'rejected';
  const reviewApproved = suitabilityReviewValid(myReview);
  const reviewUntil = suitabilityReviewValidUntil(myReview);
  const riskBlocked = riskMissing || (riskMismatch && !reviewApproved);
  // 认购页签（2026-12-06）：开放 / 满额 / 无 offering 三种状态
  // 都在这一页里解释（真下单 / 登记额度意向 / 登记认购意向），不再把无 offering 叫「咨询」。
  // 2026-12-06 内容分级：只有已确认 PI 才把 offering 状态当作可行动性信息。
  // 非 PI（游客 / 未提交 / 审核中 / 过期）只显示研究档案状态，不出现「可认购 / 额度已满」。
  const consultTabLabel = piApproved ? '认购' : '咨询';
  // 顶栏状态是可行动性信息：开放认购时「已结束」会与页面动作矛盾，按 offering 覆盖
  const effectiveStatusTag = piApproved
    ? (offeringOpen ? t('可认购') : offeringWait ? t('额度已满') : statusTag)
    : statusTag;
  const effectiveStatusTone = piApproved
    ? (offeringOpen ? 'gold' : offeringWait ? 'warn' : statusTone)
    : statusTone;
  // 海报上的实心状态胶囊（2026-12-06）：与列表卡同一套三档底色，
  // 浅底 HbPill 压在封面图上读不清。gold/warn/plain → open/wait/ended。
  const posterTone = effectiveStatusTone === 'gold' ? 'open' : effectiveStatusTone === 'warn' ? 'wait' : 'ended';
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
    if (!reviewAck) { setReviewError(t('请先勾选风险确认')); return; }
    const res = submitSuitabilityReview({
      projectId: id,
      amount: Number(signAmount || offering?.minAmount || 0),
      reason: reviewReason,
      acknowledged: reviewAck,
    });
    if (!res.ok) { setReviewError(res.error); return; }
    setAckOpen(false);
    setReviewAck(false);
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

  // 底部主按钮（2026-12-06）：所有项目统一叫「认购」，落点由认购页签里的
  // offering 状态决定（真下单 / 额度意向 / 认购意向）。
  const goSubscribe = () => {
    setTab('consult');
    setConsultJump((n) => n + 1);
  };

  // 打开「关注意向」弹层时带上已有类型：不初始化的话，确认一次就会把
  // 用户之前选的类型悄悄改成默认的第一项。
  const openInterest = () => {
    if (interest && INTEREST_TYPES.includes(interest.type)) setInterestType(interest.type);
    setInterestOpen(true);
  };

  const submitInterest = () => {
    addInterest(project.id, interestType);
    setInterestOpen(false);
    setToast?.(t('已登记关注意向'));
    setTick((n) => n + 1);
  };

  // 认购意向（2026-12-06）：无 offering 的档案只能登记意向，不产生订单、不冻结资金。
  // 先校验写入返回值再提示成功（假象页教训）。
  const submitIntent = () => {
    const rec = addInterest(project.id, '认购意向');
    if (!rec) {
      setToast?.(t('提交失败，请稍后重试'));
      return;
    }
    setIntentOpen(false);
    setToast?.(t('已登记认购意向'));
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
      <div className="hb-poster">
        <HbCover
          large
          image={project.coverImage || undefined}
          topRight={project.coverIsSector ? <small className="hb-cover-note">{t('赛道示意')}</small> : null}
          name={name}
          foot={<span>{code}</span>}
        />
        {/* 2026-12-06：57px 吸顶顶栏删除，返回与状态压到封面上。
            代价是深页不再有常驻返回——靠系统/边缘返回手势。 */}
        <div className="hb-poster-tools">
          <button
            type="button"
            className="hb-poster-back"
            aria-label={t('返回')}
            onClick={() => goBack('#projects')}
          >
            <ArrowLeft size={18} />
          </button>
          <span className={`hb-cover-status hb-cover-status--${posterTone}`}>{effectiveStatusTag}</span>
        </div>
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
          {piApproved
            ? t('过往项目资料仅供参考，不构成任何投资产品的要约、招揽或投资建议。标注“可认购”的项目现正接受认购申请。')
            : t('过往项目资料仅供一般参考，不构成任何投资产品的要约、招揽或投资建议。')}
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

              {piApproved && L(d.deal?.type) ? (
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
                  // 已有认购意向时不再用「关注意向」覆盖它：直接回认购页签。
                  if (interest?.type === '认购意向') {
                    goSubscribe();
                    return;
                  }
                  openInterest();
                }}
              >
                {!isLoggedIn ? t('登录后登记意向')
                  : interest?.type === '认购意向' ? t('已登记认购意向')
                    : interest ? `${t('已登记关注意向')} · ${t(interestLabel)}`
                      : t('登记关注意向')}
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
                        isLoggedIn={isLoggedIn}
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
                  <h2 className="hb-h2 hb-h2--lead">{t(piApproved ? '份额供应' : '交易与条款')}</h2>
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
                    <HbButton block onClick={() => navigate(`#consult/${id}`)}>
                      {t('咨询此项目')}
                    </HbButton>
                  ) : gate.locked ? (
                    <HbButton block onClick={() => navigate(gate.target)}>
                      {t(gate.ctaKey)}
                    </HbButton>
                  ) : offeringOpen ? (
                    riskMissing ? (
                      <>
                        <HbNote>
                          {riskExpired
                            ? t('风险测评已过有效期（12 个月），请重新测评后再认购。')
                            : t('认购前需完成风险测评，用于判断产品与您的风险承受能力是否匹配。')}
                        </HbNote>
                        <HbButton block onClick={() => navigate('#risk-assessment')}>
                          {riskExpired ? t('重新测评') : t('去完成风险测评')}
                        </HbButton>
                      </>
                    ) : riskBlocked ? (
                      reviewPending ? (
                        <HbNote>{t('适当性复核审核中（{id}），通过后即可认购。').replace('{id}', myReview.id)}</HbNote>
                      ) : (
                        <>
                          {/* 错配先提示，再给三条出路（2026-12-06）：重新测评 → 了解风险 → 确认后申请复核。
                              原先直接甩一个「申请理由」输入框，客户不知道错在哪、也不知道还能重测。 */}
                          {reviewRejected ? (
                            <HbNote>
                              {t('上次复核未通过：{note}').replace('{note}', myReview.reviewNote || t('未说明原因'))}
                            </HbNote>
                          ) : null}
                          <div className="hb-suit-alert">
                            <strong>{t('风险等级不匹配')}</strong>
                            <p>
                              {t('您的风险测评：{label}（{level} 级）')
                                .replace('{label}', t(suitability.assessment.label))
                                .replace('{level}', String(suitability.assessment.level))}
                            </p>
                            <p>
                              {t('本项目评级：{risk}（{level} 级）')
                                .replace('{risk}', t(offering.riskLevel))
                                .replace('{level}', String(suitability.fundRank))}
                            </p>
                            <p>{t('这类产品可能出现较大本金损失，认购前需要确认。')}</p>
                          </div>
                          <HbButton block onClick={() => navigate('#risk-assessment')}>{t('重新做风险测评')}</HbButton>
                          <div style={{ marginTop: 'var(--hb-s3)' }}>
                            <HbButton block variant="outline" onClick={() => setRiskInfoOpen((v) => !v)}>
                              {riskInfoOpen ? t('收起风险说明') : t('了解产品风险')}
                            </HbButton>
                          </div>
                          {riskInfoOpen ? (
                            <ul className="hb-bullets hb-note-list" style={{ marginTop: 'var(--hb-s3)' }}>
                              {(d.risks?.length
                                ? d.risks.slice(0, 4).map((r, i) => (
                                  <li key={i}><strong>{L(r.label)}</strong> {L(r.value)}</li>
                                ))
                                : [t('项目投资可能损失全部本金，不保证收益或退出安排。')].map((line, i) => (
                                  <li key={i}>{line}</li>
                                )))}
                            </ul>
                          ) : null}
                          <button
                            type="button"
                            className="hb-textact"
                            style={{ marginTop: 'var(--hb-s4)' }}
                            onClick={() => { setReviewError(''); setAckOpen(true); }}
                          >
                            {t('本人已了解风险，仍要申请认购')}<span aria-hidden="true">›</span>
                          </button>
                        </>
                      )
                    ) : (
                    <>
                      {reviewApproved && reviewUntil ? (
                        <HbNote>
                          {t('适当性复核已通过（有效期至 {date}），可继续认购。').replace('{date}', reviewUntil)}
                        </HbNote>
                      ) : null}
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
                      <HbButton block onClick={openInterest}>
                        {interest ? t('更新额度意向') : t('登记额度意向')}
                      </HbButton>
                    </>
                  )}

                  {latestOrder ? <OrderCard order={latestOrder} /> : null}
                </>
              ) : null}

              {!offering ? (
              <>
              <h2 className="hb-h2 hb-h2--lead">{t(piApproved ? '份额供应' : '交易与条款')}</h2>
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
                      : t('登记后，额度确认时会优先通知您。')}
                  </p>
                </div>

                {/* 暂无可供份额时只给状态与动作；条款四行只在真有数据时出现。
                    不再用「预览有库存时的样式（虚构示例）」——那是拿别家的费率给用户看。 */}
                {allocationRows.length > 0 && <HbProfileRows items={allocationRows} />}
              </PiLock>

              {isLoggedIn ? (
                /* 无 offering：只收线上认购意向，不引导到线下。
                   没有标的/价格/费率，意向不采集金额（编一个数字只会误导）。 */
                <>
                  <HbButton block onClick={() => setIntentOpen(true)}>
                    {interest?.type === '认购意向' ? t('已登记认购意向') : t('登记认购意向')}
                  </HbButton>
                </>
              ) : (
                /* 公开层只留咨询：认购需要 PI 身份，未登录访客先留资，
                   不把「登录后认购」当作陌生人的主按钮（RO：未确认 PI 不得招揽）。 */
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

              {/* 「项目咨询」从底部主按钮撤下后，问题入口降为这一页的次级动作：
                  提问不是销售动作，没必要和「认购」抢主按钮；但功能不能消失。 */}
              {isLoggedIn ? (
                <div style={{ marginTop: 'var(--hb-s4)' }}>
                  <button type="button" className="hb-textact" onClick={() => setQuestionOpen(true)}>
                    {t('提交问题')}<span aria-hidden="true">›</span>
                  </button>
                </div>
              ) : null}

            </>
          ) : null}
        </div>

      </div>

      {/* 底部固定操作条（2026-12-06）：所有项目统一「认购」。
          点它切到认购页签，那里按 offering 状态给真下单 / 额度意向 / 认购意向。
          「项目咨询」不再占主按钮，问题入口移到认购页签的次级动作里。 */}
      {tab !== 'consult' ? (
      piApproved ? (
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
        <button type="button" className="hb-dact hb-dact--primary" onClick={goSubscribe}>
          {t('认购')}
        </button>
      </div>
      ) : isLoggedIn ? (
      /* KYC 通过但 PI 未确认 / 过期：公开层只给咨询与认证入口。
         过期用户额外给「查看持仓」——服务面不能因销售资格过期而锁死。 */
      <div className="hb-dactbar">
        {gate.pi === PI_STATUS.EXPIRED ? (
          <button
            type="button"
            className="hb-dact"
            onClick={() => navigate('#invest')}
          >
            {t('查看持仓')}
          </button>
        ) : (
          <button
            type="button"
            className="hb-dact"
            onClick={() => navigate(`#consult/${id}`)}
          >
            {t('咨询')}
          </button>
        )}
        <button
          type="button"
          className="hb-dact hb-dact--primary"
          style={{ flex: 1 }}
          onClick={() => navigate(gate.target)}
        >
          {t(gate.ctaKey)}
        </button>
      </div>
      ) : (
      /* 游客：研究可读，动作只留咨询。认购与条款在 PI 确认后才出现。 */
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

      {/* 无 offering 的认购意向（2026-12-06）：只登记需求，不产生订单、不冻结资金。
          没有标的条款就不采集金额——编一个数字比不显示更糟。 */}
      <HbSheet open={intentOpen} title={t('登记认购意向')} onClose={() => setIntentOpen(false)}>
        <p className="hb-p">{name}</p>
        <p className="hb-p">{t('暂无可供份额')} · {t('登记后，额度确认时会优先通知您。')}</p>
        <HbButton block onClick={submitIntent}>{t('确认意向')}</HbButton>
      </HbSheet>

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

      {/* 认购风险确认（2026-12-06）：错配销售的证据链——客户先确认，再由 RO 复核。
          没有这一步，复核单只能证明平台知道错配，不能证明客户知情。 */}
      <HbSheet open={ackOpen} title={t('认购风险确认')} onClose={() => setAckOpen(false)}>
        <p className="hb-p">
          {t('您的风险承受等级低于本项目评级，认购前请确认已了解以下事项。')}
        </p>
        <ul className="hb-bullets hb-note-list" style={{ margin: 'var(--hb-s3) 0 var(--hb-s4)' }}>
          <li>{t('本项目评级为{risk}，可能需要承受较大本金损失。').replace('{risk}', t(offering?.riskLevel || ''))}</li>
          <li>{t('项目投资可能损失全部本金，不保证收益或退出安排。')}</li>
          <li>{t('锁定期与流动性安排以认购协议为准。')}</li>
        </ul>
        <label className="form-checkbox-group">
          <input
            type="checkbox"
            checked={reviewAck}
            onChange={(e) => { setReviewAck(e.target.checked); setReviewError(''); }}
          />
          <span>{t('我已阅读并理解上述风险，我的风险承受等级低于本产品评级，仍自愿申请认购。')}</span>
        </label>
        <label className="hb-field" style={{ marginTop: 'var(--hb-s4)' }}>
          <span>{t('申请理由（选填）')}</span>
          <textarea
            rows={3}
            value={reviewReason}
            onChange={(e) => setReviewReason(e.target.value)}
            placeholder={t('可说明投资经验、集中度与风险承受依据')}
          />
        </label>
        {reviewError ? <p className="hb-poffer-error">{reviewError}</p> : null}
        <div style={{ marginTop: 'var(--hb-s4)' }}>
          <HbButton block onClick={submitReview} disabled={!reviewAck}>
            {t('提交复核申请')}
          </HbButton>
        </div>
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
