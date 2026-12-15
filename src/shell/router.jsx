// 共享路由表（2026-10-09 嵌入集团 APP 方案 · 方案A）：APP 端页面组件的 lazy 清单与
// path→页面渲染映射。独立原型壳（App.jsx）与嵌入壳（embed/EmbedApp.jsx）共用——
// 新增页面只改这里，双壳自动同步（原 App.jsx renderPage switch 等价搬入，props 逐项未动）。

import { lazy, useEffect } from 'react';
import ScreenGuard from '../components/ScreenGuard';
import ComingSoon from '../components/ComingSoon';
import { DigitalAssetBoundary } from '../components/ServiceGate';
import { isFeatureLocked } from '../mock/features';

// APP 端页面按需加载（2026-09-24 主包瘦身 Phase 1 模式延续：36 页全部 lazy）
// 2026-10-16 首期裁剪：资产树 13 页路由摘除（钱包/出入金/换汇/银行户口/持仓/报告等线上账本页，
// 文件保留不删，二期按「线下转账+凭证登记」新形态恢复）；
// 2026-10-19：#subscriptions 汇总页摘除（无入口死页 + 死循环，见下方 case 区注释），
// spv-sign 保持摘除；2026-12-15：#inquiries / #my-subscription 随咨询记录入口下线，
// 旧深链重定向 #profile
// 首屏后预取（2026-12-02 P0-1）：三个一级页 + 两个详情模板。
// lazy 与预取必须共用同一个 loader —— 各写一次 import() 会被 Vite 打成两份 chunk。
const loadDiscoverFeed = () => import('../pages/DiscoverFeed');
const loadHome = () => import('../pages/Home');
const loadProjectDetail = () => import('../pages/ProjectDetail');
const loadEventDetail = () => import('../pages/EventDetail');
const loadProfile = () => import('../pages/Profile');
const DiscoverFeed = lazy(loadDiscoverFeed);
const HomePage = lazy(loadHome);
const RiskAssessment = lazy(() => import('../pages/RiskAssessment'));
const HelpCenter = lazy(() => import('../pages/HelpCenter'));
const ProjectDetail = lazy(loadProjectDetail);
const SearchPage = lazy(() => import('../pages/Search'));
const EventDetail = lazy(loadEventDetail);
const Favorites = lazy(() => import('../pages/Favorites'));
const CompareProjects = lazy(() => import('../pages/CompareProjects'));
const ViewHistory = lazy(() => import('../pages/ViewHistory'));
const MyEvents = lazy(() => import('../pages/MyEvents'));
const Profile = lazy(loadProfile);
const Notifications = lazy(() => import('../pages/Notifications'));
const Support = lazy(() => import('../pages/Support'));
const Settings = lazy(() => import('../pages/Settings'));
const PersonalInfo = lazy(() => import('../pages/PersonalInfo'));
const SecurityCenter = lazy(() => import('../pages/SecurityCenter'));
const About = lazy(() => import('../pages/About'));
// 立即咨询（2026-12-02）：游客从探索页头胶囊进入的留资页
const Consult = lazy(() => import('../pages/Consult'));
// 专业投资者服务（2026-12-06）：公开层唯一的产品入口，不出现任何产品名称。
const PiServices = lazy(() => import('../pages/PiServices'));
// 设计基座评审页（2026-12-01 APP 重做 · 批次①）：不进导航，仅 #ui-kit 深链可达
const UiKit = lazy(() => import('../pages/UiKit'));
// 新模块（2026-12-05）：组合结构 / 投资日历 / 文件中心 / 我的顾问 /
// 年度足迹 / 投资计算器。全部由现有 seed 派生，不新增内容运营。
const PortfolioHealth = lazy(() => import('../pages/PortfolioHealth'));
const ManageCalendar = lazy(() => import('../pages/ManageCalendar'));
const DocumentCenter = lazy(() => import('../pages/DocumentCenter'));
const Cies = lazy(() => import('../pages/Cies'));
// CIES 交易文件（2026-12-14）：A4 纸面查看态 + 下载；账户自有凭证，与受控文件不同
const CiesDoc = lazy(() => import('../pages/CiesDoc'));
// RWA 代幣化落地頁（2026-12-14）：服務介紹 + 留資，公開頁；本期無對外入口（深鏈可達）
const Rwa = lazy(() => import('../pages/Rwa'));
const AdvisorPage = lazy(() => import('../pages/Advisor'));
const AnnualReview = lazy(() => import('../pages/AnnualReview'));
const FeeCalculator = lazy(() => import('../pages/FeeCalculator'));
// 第二批（2026-12-05）：研究 / 赛道详情 / 持仓详情 / 待办中心
const InsightDetail = lazy(() => import('../pages/InsightDetail'));
// 受控文件阅读页（2026-12-14）：项目材料 / 基金文件只在 App 内打开，不提供下载。
const DocumentReader = lazy(() => import('../pages/DocumentReader'));
const SectorDetail = lazy(() => import('../pages/SectorDetail'));
const HoldingDetail = lazy(() => import('../pages/HoldingDetail'));
// 服务域（2026-12-05）：分配通知单 + 投后简报 / 规划 / 交易进度（原认购进度 / 缴款计划）。
// 专属服务页与待办页均已下线：动作类提示留在拦截点，等待类留在业务页。
const DistributionNotice = lazy(() => import('../pages/DistributionNotice'));
const Briefing = lazy(() => import('../pages/Briefing'));
const Planning = lazy(() => import('../pages/Planning'));
const PaymentPlan = lazy(() => import('../pages/PaymentPlan'));
// 资产域（2026-12-05）：全景财富 / 质押额度；资金日历已并入 #calendar
const WealthOverview = lazy(() => import('../pages/WealthOverview'));
const Pledge = lazy(() => import('../pages/Pledge'));
// 闲置资金自动申购（2026-12-06）：资金页入口 → 授权控制台
const IdleCash = lazy(() => import('../pages/IdleCash'));
// 项目认购单据（2026-12-05）：回执 / 份额确认 / 退款 / 撤销四态共用一页
const SubscriptionDoc = lazy(() => import('../pages/SubscriptionDoc'));
// 多主体与税务（2026-12-05）：只读合并视图
const Entities = lazy(() => import('../pages/Entities'));
const TaxStatus = lazy(() => import('../pages/TaxStatus'));
// 投资（2026-12-01 壳层）：一级导航第二格——认购目录 + 我的认购
const Invest = lazy(() => import('../pages/Invest'));
// 个人信息收集清单（2026-11-24）：法务 Final 定稿对客展示，我的页关于下一栏进入
const PrivacyList = lazy(() => import('../pages/PrivacyList'));
const ChangeEmail = lazy(() => import('../pages/ChangeEmail'));
const KYCStart = lazy(() => import('../pages/KYCStart'));
const KYCIdUpload = lazy(() => import('../pages/KYCIdUpload'));
const KYCAddressProof = lazy(() => import('../pages/KYCAddressProof'));
const KYCSubmitted = lazy(() => import('../pages/KYCSubmitted'));
const KYCPI = lazy(() => import('../pages/KYCPI'));
const PISubmitted = lazy(() => import('../pages/PISubmitted'));
// 一期基金（线下收款 + 人工确认 + 结单）
const FundDetail = lazy(() => import('../pages/FundDetail'));
const FundSubscribe = lazy(() => import('../pages/FundSubscribe'));
const FundRedeem = lazy(() => import('../pages/FundRedeem'));
const FundStatements = lazy(() => import('../pages/FundStatements'));
const FundStatementDetail = lazy(() => import('../pages/FundStatementDetail'));
const FundStatementExports = lazy(() => import('../pages/FundStatementExports'));
const FundPeriodStatement = lazy(() => import('../pages/FundPeriodStatement'));
const Receipt = lazy(() => import('../pages/Receipt'));
const MailPreview = lazy(() => import('../pages/MailPreview'));
// 委托账户（2026-11-13）：只读展示 + 成交通知单 + 日结单；2026-11-16 增提取申请页（协议 10）
const MandateDetail = lazy(() => import('../pages/MandateDetail'));
const MandateWithdraw = lazy(() => import('../pages/MandateWithdraw'));
const MandateTrades = lazy(() => import('../pages/MandateTrades'));
const MandateAdvice = lazy(() => import('../pages/MandateAdvice'));
// 委托域凭证（2026-11-16）：单据页只放委托自己的月报 + 成交通知单；合约事实进独立页
const MandateStatements = lazy(() => import('../pages/MandateStatements'));
// 委托月报详情（2026-11-20）：只读已出具快照，版式与月结单同（单纸 + DocViewport）
const MandateReport = lazy(() => import('../pages/MandateReport'));
const MandateAgreement = lazy(() => import('../pages/MandateAgreement'));
// 全部持仓（2026-11-16）：详情页卡内只放前 5 只，全量走这一页
const MandateHoldings = lazy(() => import('../pages/MandateHoldings'));
// 资金记录（2026-11-16）：B 户现金流水（结果旁边的过程入口）
const MandateCash = lazy(() => import('../pages/MandateCash'));
const DailyStatement = lazy(() => import('../pages/DailyStatement'));
// 资产 / 资金（2026-10-28 一期闭环恢复：资产只读聚合 + 资金公共模块最小 4 条路由）
// 2026-11-02 资金审查收尾：#wallet 摘除——资金域归属地为 #asset，#wallet 全仓无正向入口
// （仅子页返回兜底引用，正常点击路径到不了），Wallet.jsx 文件保留不删，二期随资金域重估再定
const AssetOverview = lazy(() => import('../pages/AssetOverview'));
// 自托管钱包（2026-12-10）：Web3 环境的落点；不接外部系统，全部本地演示数据。
const WalletApp = lazy(() => import('../pages/wallet/WalletApp'));

// 旧路径重定向（2026-12-10）：托管根页退场，深链落到资金页数币签。
function Redirect({ to, navigate, replaceNavigate }) {
  useEffect(() => {
    (replaceNavigate || navigate)(to);
  }, [to, navigate, replaceNavigate]);
  return null;
}
// 资产走势（2026-11-02 接回）：文件与样式一直在，首期裁剪只摘了入口；
// hero 迷你走势是它的唯一入口，点进去不能落回资讯页。
const AssetTrend = lazy(() => import('../pages/AssetTrend'));
const BankCards = lazy(() => import('../pages/BankCards'));
const BankCardAdd = lazy(() => import('../pages/BankCardAdd'));
const Transactions = lazy(() => import('../pages/Transactions'));
const FundOperation = lazy(() => import('../pages/FundOperation'));
// 换汇（2026-12-06 接回）：人工在银行内处理；路由 / 数据层 / 资金明细收单三处同日补齐
const Exchange = lazy(() => import('../pages/Exchange'));
const FundRequestDetail = lazy(() => import('../pages/FundRequestDetail'));
const TransactionDetail = lazy(() => import('../pages/TransactionDetail'));
// 数字资产（2026-11-04）：托管钱包对客页面由基金 APP 承担，模块可整体摘除
const CryptoWallet = lazy(() => import('../pages/CryptoWallet'));
const CryptoDeposit = lazy(() => import('../pages/CryptoDeposit'));
const CryptoWithdraw = lazy(() => import('../pages/CryptoWithdraw'));
const CryptoCashout = lazy(() => import('../pages/CryptoCashout'));
const CryptoAddresses = lazy(() => import('../pages/CryptoAddresses'));
const CryptoRecords = lazy(() => import('../pages/CryptoRecords'));
const Convert = lazy(() => import('../pages/Convert'));
const ConvertDetail = lazy(() => import('../pages/ConvertDetail'));

// 渲染 APP 端页面（门控放行后调用）。
// ctx: { navigate, goBack, setToast, isLoggedIn, setIsLoggedIn, embed }
// 基金域 + 结单类路由（2026-11-13 防截屏演示）：切离页面时全白遮罩，见 components/ScreenGuard.jsx。
// 结单导出/期间结单/回单/邮件校样（11-12 线）与结单详情同属敏感数据页，一并纳入——
// 防详情页不防导出页等于保护不全。范围超出会议字面（基金详情页），属「基金域全部页面」拍板的自然延伸。
const SCREEN_GUARD_PATHS = new Set([
  // 受控文件（2026-12-14）：切离 App 时全白遮罩，避免后台切换后内容仍留在系统任务缩略图里。
  'doc',
  'funds', 'fund', 'fund-subscribe', 'fund-redeem', 'fund-orders', 'payment-plan',
  'fund-statements', 'fund-statement', 'fund-statement-exports',
  'fund-period-statement', 'receipt', 'mail-preview',
  // 委托账户与日结单同属「持仓/资产类敏感页」，一并纳入防切离展示；
  // 提取申请页（2026-11-16）是委托域资金动作页，同口径纳入
  'mandate-detail', 'mandate-withdraw', 'mandate-trades', 'mandate-advice', 'daily-statement',
  // 委托月报（2026-11-20）与日结单同属敏感单据页
  'mandate-report',
  // 委托域新增两页（2026-11-16）：委托单据 / 委托协议同属持仓与条款类敏感页
  'mandate-statements', 'mandate-agreement', 'mandate-holdings', 'mandate-cash',
]);

// 数字资产服务的全部入口路径（2026-12-03）：确认页对整组生效，不只挡首页
const DIGITAL_ASSET_PATHS = new Set([
  'crypto', 'crypto-deposit', 'crypto-withdraw', 'crypto-addresses', 'crypto-records', 'crypto-map',
  'convert', 'convert-records', 'convert-detail',
  'crypto-cashout', // 数币法币通道（2026-12-15 · VATP）：兑换+出金一次提交
]);

// 锁态透出（2026-12-06）：已建好的功能把真页面垫在磨砂层下，锁态文案浮在卡片里。
// 只有实体页存在的功能才给预览；数字资产子路径不预览——URL 说充值、画面却是钱包，
// 比纯文字锁页更容易误读。CryptoWallet 收 preview 是为了跳过 sweepCryptoUnlocks()
// （唯一会在挂载时写数据的页面，锁态下不该改余额）。
function lockedPreview(key, path) {
  if (key === 'crypto') {
    if (path && path !== 'crypto') return null;
    return <CryptoWallet preview navigate={() => {}} goBack={() => {}} />;
  }
  if (key === 'pledge') return <Pledge goBack={() => {}} />;
  return null;
}

// 首屏渲染完成后的空闲预取清单（App.jsx 消费）。顺序 = 用户最可能先点的顺序：
// 默认落点 #projects → 路演段 → 我的 → 两个详情模板。
export const PAGE_PREFETCH = [
  loadHome,
  loadDiscoverFeed,
  loadProfile,
  loadProjectDetail,
  loadEventDetail,
];

export function renderAppPage(path, param, ctx) {
  // 功能锁态（2026-12-03 · 先建后锁）：crypto 已于 2026-12-06 开闸（features.js 为 LIVE），
  // 本分支只在把 state 改回 locked 时生效；锁住的服务不该再让用户签一份开通确认。
  // 数法转换 / CIES 的锁态（2026-12-10 自查补）：入口仍在，点进来是统一说明页，
  // 与质押、数字资产同一套 ComingSoon，不另造空壳。
  if (isFeatureLocked('convert') && (path === 'convert' || path === 'convert-records' || path === 'convert-detail')) {
    return (
      <ComingSoon
        feature="convert"
        onBack={() => ctx.goBack('#asset')}
      />
    );
  }
  // 数币法币通道（2026-12-15 · VATP）：锁态深链收口；hidden 由 hiddenRedirectForAppPath 按 redirectTo 收口
  if (isFeatureLocked('vatp') && path === 'crypto-cashout') {
    return (
      <ComingSoon
        feature="vatp"
        onBack={() => ctx.goBack('#asset')}
      />
    );
  }
  if (isFeatureLocked('cies') && (path === 'cies' || path === 'cies-doc')) {
    return (
      <ComingSoon
        feature="cies"
        onBack={() => ctx.goBack('#profile')}
      />
    );
  }
  if (isFeatureLocked('rwa') && path === 'rwa') {
    return (
      <ComingSoon
        feature="rwa"
        onBack={() => ctx.goBack('#home')}
      />
    );
  }
  if (isFeatureLocked('crypto') && DIGITAL_ASSET_PATHS.has(path)) {
    return (
      <ComingSoon
        feature="crypto"
        preview={lockedPreview('crypto', path)}
        onBack={() => ctx.goBack('#asset')}
      />
    );
  }
  const page = renderAppPageInner(path, param, ctx);
  // 数字资产账户（2026-12-04）：进入前必须先完成开通确认。
  // 闸门放在路由层而不是页面里——深链、历史返回、演示重置后直入 #crypto* 都绕不过去。
  // 取消回资产页：数字资产入口在资产域，不是探索页。
  const body = DIGITAL_ASSET_PATHS.has(path)
    ? <DigitalAssetBoundary onClose={() => ctx.goBack('#asset')}>{page}</DigitalAssetBoundary>
    : page;
  if (!SCREEN_GUARD_PATHS.has(path)) return body;
  return (
    <>
      <ScreenGuard />
      {body}
    </>
  );
}

function renderAppPageInner(path, param, ctx) {
  const { navigate, replaceNavigate, goBack, setToast, isLoggedIn, setIsLoggedIn, embed, param2, param3 } = ctx;
  // 认证流程的统一出口（2026-12-06 定版，2026-12-07 改落点）：
  // 「关闭 / 离开」是一次有目的地的动作，不是导航回退——此前用 goBack('#profile')，栈顶就是
  // 上一步，表现为「3/3 点离开落回 2/3，且上传件与 eKYC 已被清空」的半状态页。
  // 用 replace 而不是 push：退出后系统返回不该再回到那张流程页。
  // 落点由「个人信息」改为「探索」（2026-12-07 拍板 B 方案）：探索页头的认证进度条
  // （AuthNudge）按第一道未过的闸门承接进度，「回到哪里 / 下一步做什么」一屏说清；
  // 个人信息页仍可从「我的」进入看三道闸门全貌。toast 文案由页面传入（router 不持有 t）。
  const exitVerification = (toastMsg) => {
    replaceNavigate('#projects');
    if (toastMsg) setToast(toastMsg);
  };
  switch (path) {
    case 'search':
      return <SearchPage navigate={navigate} goBack={goBack} isLoggedIn={isLoggedIn} />;
    // 首页（2026-12-14）：资产 + 双格运营位 + 待确权 + 快捷。
    // 游客与 KYC 未过用户走页内公开层分支，不在这里重定向——首页是默认落点，
    // 一进门就被甩去认证页会让「这个 App 有什么」无从回答。
    case 'home':
      return <HomePage navigate={navigate} isLoggedIn={isLoggedIn} />;
    case 'events':
    case 'projects':
    case 'insights':
    case 'funds':
      // 2026-12-14：探索四段合成一条滚动（DiscoverFeed），四个 hash 是同一份文档的四个落点。
      // focus 只决定初始落点；段切换由滚动与点按驱动，地址用 replace 跟随，不压导航栈。
      // 2026-12-15：基金「持仓明细」二级页下线，旧深链重定向到财富页基金签（不压栈）。
      if (path === 'funds' && param === 'holdings') {
        return <Redirect to="#invest/funds" navigate={navigate} replaceNavigate={replaceNavigate} />;
      }
      return (
        <DiscoverFeed
          focus={path}
          navigate={navigate}
          replaceNavigate={replaceNavigate}
          goBack={goBack}
          setToast={setToast}
          isLoggedIn={isLoggedIn}
          embed={embed}
        />
      );
    case 'project':
      // key=param：项目详情之间直接跳转（列表/搜索/相关项目）时 React 会复用实例，
      // useState 的页签初值不会重算——上一条的「咨詢」会带进下一条。
      return <ProjectDetail key={param} id={param} navigate={navigate} goBack={goBack} setToast={setToast} isLoggedIn={isLoggedIn} />;
    // 咨询记录下线（2026-12-15）：旧问卷订阅记录已无新增来源，入口移除；旧深链回落「我的」
    case 'inquiries':
      return <Redirect to="#profile" navigate={navigate} replaceNavigate={replaceNavigate} />;
    case 'event':
      // key=param：详情页之间直接跳转（#event/e4 → #event/e2）时组件会被复用，
      // isRegistered 等 useState 初值不会重算，会带着上一场的报名态（2026-12-01 实测）
      return <EventDetail key={param} id={param} navigate={navigate} goBack={goBack} setToast={setToast} isLoggedIn={isLoggedIn} />;
    case 'my-subscription':
      return <Redirect to="#profile" navigate={navigate} replaceNavigate={replaceNavigate} />;
    case 'favorites':
      // 我的 · 关注项目（2026-12-02）：项目卡星标的落点
      return <Favorites navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'compare':
      // 项目对比（2026-12-02）：对比是多项目任务，不在详情页弹层里完成
      return <CompareProjects navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'history':
      // 我的 · 浏览记录（2026-12-02）：详情页被动痕迹的落点，金刚区第二格
      return <ViewHistory navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'my-events':
      // 我的 · 我的路演（2026-12-02）：报名记录的落点，金刚区第三格
      return <MyEvents navigate={navigate} goBack={goBack} />;
    // 一期基金
    case 'fund':
      return <FundDetail id={param} navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'fund-subscribe':
      return <FundSubscribe id={param} navigate={navigate} goBack={goBack} setToast={setToast} />;
    // 赎回申请（2026-10-28 P2）：param = holdingId，不是 fundId——
    // 同一只基金可能多币种持仓，赎回对象必须是"那一笔持仓"
    case 'fund-redeem':
      // param2 = 入口来源：asset 表示从资产页持仓行进来，返回要回资产页（2026-10-28 双入口）
      return <FundRedeem id={param} from={param2} navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'fund-statements':
      return <FundStatements key={param || 'default'} initialTab={param} navigate={navigate} goBack={goBack} />;
    case 'fund-statement':
      return <FundStatementDetail id={param} navigate={navigate} goBack={goBack} />;
    // 导出记录（2026-11-12）：结单导出的申请/生成/下载状态都在这里，不挂在结单页里做二级 tab
    case 'fund-statement-exports':
      return <FundStatementExports navigate={navigate} goBack={goBack} />;
    // 期间结单预览（2026-11-12）：param=起始日、param2=截止日，直接决定聚合区间
    case 'fund-period-statement':
      return <FundPeriodStatement from={param} to={param2} goBack={goBack} setToast={setToast} />;
    // 单次资金变动回单：param=单据类型、param2=单据 id
    case 'receipt':
      return <Receipt type={param} id={param2} goBack={goBack} setToast={setToast} />;
    // 邮件校样页（不挂入口）：param=类型、param2=id、param3=期间结单截止日
    case 'mail-preview':
      return <MailPreview type={param} id={param2} to={param3} goBack={goBack} />;
    // 2026-12-15：基金订单并进统一「交易进度」页基金签，旧深链重定向（不压栈）
    case 'fund-orders':
      return <Redirect to="#payment-plan/funds" navigate={navigate} replaceNavigate={replaceNavigate} />;
    // 委托账户（2026-11-13）：只读页面。param = 账户 id / 交易 id / 日结单 id
    case 'mandate-detail':
      return <MandateDetail id={param} navigate={navigate} goBack={goBack} />;
    // 提取申请（2026-11-16 · 协议 10）：委托 B → 现金 A 的第一段；无参读当前用户唯一委托户
    case 'mandate-withdraw':
      return <MandateWithdraw navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'mandate-trades':
      return <MandateTrades navigate={navigate} goBack={goBack} />;
    case 'mandate-advice':
      return <MandateAdvice id={param} goBack={goBack} />;
    // 委托单据（2026-11-16）：月报 + 成交通知单；不接基金月结单/交易确认单
    case 'mandate-statements':
      return <MandateStatements navigate={navigate} goBack={goBack} />;
    case 'mandate-report':
      return <MandateReport id={param} goBack={goBack} />;
    case 'mandate-agreement':
      return <MandateAgreement goBack={goBack} navigate={navigate} />;
    // 全部委托持仓（2026-11-16）：详情页卡内预览 5 条，全量在此
    case 'mandate-holdings':
      return <MandateHoldings goBack={goBack} />;
    // 资金记录（2026-11-16）：现金的过程；买入行可点进成交通知单
    case 'mandate-cash':
      return <MandateCash goBack={goBack} navigate={navigate} />;
    case 'daily-statement':
      return <DailyStatement id={param} goBack={goBack} />;
    // 资产 / 资金公共模块（2026-10-28 恢复；app/withdraw/bank-cards/transactions 资金路由全量接线——
    // 下方 bank-cards/transactions 两个 case 即当日补齐；#wallet 已于 2026-11-02 摘除，见上方注释）
    // 换汇（2026-12-06 接回）：2026-11-02 三层收口（路由 / Wallet 入口 / 数据层兜底）同日恢复，
    // 入口在资金页宫格；冻结改为 exchangeRequests 派生，资金页「冻结」会自动含在途换汇。
    case 'asset':
      return <AssetOverview key={param || 'default'} navigate={navigate} goBack={goBack} initialTab={param} />;
    case 'asset-trend':
      return <AssetTrend navigate={navigate} goBack={goBack} />;
    // 自托管钱包（2026-12-10）：Web3 环境的落点。param = 视图，param2 = 币种/编号。
    case 'wallet':
      return (
        <WalletApp
          view={param || 'home'}
          arg={param2}
          navigate={navigate}
          goBack={goBack}
          setToast={setToast}
        />
      );
    // case 'wallet' 2026-11-02 摘除（死页：全仓无正向入口，仅子页返回兜底引用——兜底已改 #asset），
    // #wallet 深链落 default 资讯页。二期恢复 = lazy 清单 + 本 case + Wallet.jsx 头注释三处同步
    // 2026-10-28：APP 侧收口——银行户口（白名单验证 + eDDA 授权）、交易流水接回。
    // 这两页文件一直在，只是首期裁剪时摘了入口；eDDA 的「模拟授权」按钮已改为跳本页授权。
    // 换汇 2026-11-02 口径收口：入口/路由/数据层三层拦截（见上方 case 区注释）
    case 'bank-cards':
      return <BankCards navigate={navigate} goBack={goBack} setToast={setToast} />;
    // 添加银行户口（2026-11-04）：由底部弹层改为独立页；param 传当前选中币种，如 #bank-card-add/USD
    case 'bank-card-add':
      return <BankCardAdd navigate={navigate} goBack={goBack} setToast={setToast} currency={param} />;
    case 'transactions':
      return <Transactions navigate={navigate} replaceNavigate={replaceNavigate} goBack={goBack} param={param} />;
    case 'fund-operation':
      return <FundOperation mode={param || 'deposit'} navigate={navigate} goBack={goBack} />;
    // 换汇（2026-12-06 接回；2026-11-02 曾三层收口，现同日恢复路由 / 功能开关 / 数据层）
    case 'exchange':
      return <Exchange navigate={navigate} goBack={goBack} />;
    // 数字资产（2026-11-04）：全部挂在 #crypto/* 命名空间，入口在资产页；
    // 2026-12-10：托管根页退场——Web3 胶囊改指自托管钱包；#crypto 深链落到资金页数币签。
    case 'crypto':
      return <Redirect to="#asset/crypto" navigate={navigate} replaceNavigate={replaceNavigate} />;
    case 'crypto-deposit':
      return <CryptoDeposit param={param} navigate={navigate} goBack={goBack} />;
    case 'crypto-withdraw':
      return <CryptoWithdraw navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'crypto-cashout':
      // 数币法币通道（2026-12-15 · VATP）：兑换 + 出金一次提交
      return <CryptoCashout navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'crypto-addresses':
      return <CryptoAddresses navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'crypto-records':
      return <CryptoRecords navigate={navigate} goBack={goBack} />;
    case 'convert':
      // param='fiat_to_crypto'：出金页「持有数币」入口（vatp 隐藏时的回落），记单来源 fiat-withdraw
      return <Convert param={param} navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'convert-records':
      // 2026-12-14：兑换记录并入资金明细第五签（与货币兑换同构），旧深链落到同一页
      return <Transactions navigate={navigate} replaceNavigate={replaceNavigate} goBack={goBack} param="convert" />;
    case 'convert-detail':
      return <ConvertDetail id={param} goBack={goBack} />;
    // CryptoMap 内部演示页已移出投资人路由（2026-11-13 阶段 2，文件保留）：
    // 旧深链按 fund-requests 的先例重定向到数字资产记录，不落 404
    case 'crypto-map':
      return <CryptoRecords navigate={navigate} goBack={goBack} />;
    case 'fund-requests':
      // 2026-10-29：资金申请页已并入「资金明细」，旧深链落到同一页（默认筛「全部状态」即可看到在途单）
      return <Transactions navigate={navigate} goBack={goBack} param={param} />;
    case 'fund-request':
      return <FundRequestDetail id={param} navigate={navigate} goBack={goBack} />;
    // 交易详情（2026-11-02）：无申请单的历史导入流水详情出口，资金明细行统一跳详情的落点
    case 'transaction':
      return <TransactionDetail id={param} goBack={goBack} />;
    // 2026-10-16 首期裁剪：资产树 13 路由摘除（wallet/transactions/fund-requests/fund-request/
    // fund-operation/holdings/assets/asset-trend/exchange/bank-cards/funds/reports/spv-sign）——
    // 命中即落 default 分支（资讯页）。
    // 2026-11-02：asset-trend 已接回（hero 迷你走势的落地页）；其余状态见各 case 注释。
    // 2026-10-19：#subscriptions 汇总页摘除（双壳均无活入口的死页；深链直入后列表⇄详情
    // 双返回键成死循环）。
    // 2026-10-22 RO 整改：#project-heat（申购热度页）与 #reports（合规报告）随页面下线一并摘除；
    // 项目认购已线上（2026-12-05，projectOfferings / projectOrders）；
    // 2026-12-15：咨询记录（旧问卷 subscriptions）入口移除，Inquiries/MySubscription 下線，
    // #inquiries 与 #my-subscription 深链重定向 #profile；后台问卷与年度足迹数据保留。
    case 'about':
      return <About navigate={navigate} goBack={goBack} setToast={setToast} />;
    // 立即咨询（2026-12-02）：游客留资页。不设 PI / KYC 门——拦的是申购，不是问询
    case 'consult':
      return <Consult navigate={navigate} goBack={goBack} setToast={setToast} isLoggedIn={isLoggedIn} projectId={param} />;
    case 'pi-services':
      return <PiServices navigate={navigate} goBack={goBack} isLoggedIn={isLoggedIn} />;
    // 设计基座评审页（2026-12-01 APP 重做 · 批次①）：不进导航，仅 #ui-kit 深链可达
    case 'ui-kit':
      return <UiKit navigate={navigate} />;
    // 投资（2026-12-01 壳层）：一级导航第二格——已投的（基金 / 项目持仓）
    // routeParam=funds|projects：即时申赎成功后的定向落点（#invest/funds）。
    case 'invest':
      return (
        <Invest
          navigate={navigate}
          replaceNavigate={replaceNavigate}
          isLoggedIn={isLoggedIn}
          routeParam={param}
        />
      );
    // 风险测评 / 适当性（2026-12-03）：申购前的用户侧风险等级，结果存 data.js riskAssessments
    case 'risk-assessment':
      return <RiskAssessment goBack={goBack} />;
    // 新模块（2026-12-05）；赛道地图已于 2026-12-06 下线（抽屉成为唯一赛道面），
    // 旧深链在 App 首帧重定向到 #projects，这里不再保留 case。
    case 'portfolio-health':
      return <PortfolioHealth navigate={navigate} goBack={goBack} />;
    case 'calendar':
      return <ManageCalendar view={param} from={param2} goBack={goBack} />;
    case 'cies':
      return <Cies navigate={navigate} goBack={goBack} setToast={setToast} isLoggedIn={isLoggedIn} />;
    case 'cies-doc':
      return <CiesDoc key={param} id={param} navigate={navigate} goBack={goBack} />;
    // RWA 代幣化落地頁（2026-12-14）：服務介紹 + 留資（仿 consult，游客可提交）。
    case 'rwa':
      // 页面内唯一动作是留资表单，不跳站内其他页；goBack 供顶栏返回。
      return <Rwa goBack={goBack} setToast={setToast} isLoggedIn={isLoggedIn} />;
    case 'documents':
      return <DocumentCenter navigate={navigate} goBack={goBack} />;
    case 'advisor':
      return <AdvisorPage navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'annual-review':
      return <AnnualReview goBack={goBack} />;
    case 'fee-calculator':
      return <FeeCalculator goBack={goBack} />;
    // 第二批（2026-12-05）
    case 'insight':
      return <InsightDetail key={param} id={param} navigate={navigate} goBack={goBack} isLoggedIn={isLoggedIn} />;
    // 受控文件（2026-12-14）：路由对游客可见，PI 门控在页内判——保住文件上下文，
    // 不走路由重定向（否则用户只看到「去认证」，不知道自己在看哪份文件）。
    case 'doc':
      return <DocumentReader key={param} assetId={param} navigate={navigate} goBack={goBack} isLoggedIn={isLoggedIn} />;
    case 'sector':
      return <SectorDetail key={param} id={param} from={param2} navigate={navigate} goBack={goBack} setToast={setToast} isLoggedIn={isLoggedIn} />;
    case 'holding':
      return <HoldingDetail key={param} id={param} navigate={navigate} goBack={goBack} setToast={setToast} />;
    // 分配通知单复用单据版式；待办页已下线，深链由 features.tasks 落 #profile
    case 'distribution':
      return <DistributionNotice key={param} id={param} navigate={navigate} goBack={goBack} />;
    case 'briefing':
      return <Briefing navigate={navigate} goBack={goBack} />;
    case 'planning':
      return <Planning navigate={navigate} goBack={goBack} />;
    // 交易进度（2026-12-15 统一页；原「缴款计划」→「认购进度」）：基金签默认 + 项目签；
    // routeParam=funds|projects（旧 #payment-plan/<orderId> 仍兼容），subParam=筛选/订单号。
    case 'payment-plan':
      return (
        <PaymentPlan
          routeParam={param}
          subParam={param2}
          navigate={navigate}
          replaceNavigate={replaceNavigate}
          goBack={goBack}
          setToast={setToast}
        />
      );
    // 资产域（2026-12-05）：全景财富 / 质押额度；资金日历并入 #calendar/cash
    case 'wealth-overview':
      return <WealthOverview navigate={navigate} goBack={goBack} />;
    case 'cashflow':
      return <ManageCalendar view="cash" from="asset" goBack={goBack} />;
    // 闲置资金（2026-12-06）：货基自动申购授权控制台
    case 'idle-cash':
      return <IdleCash navigate={navigate} goBack={goBack} />;
    // 质押额度（2026-12-05）：形态属第 8 类证券保证金融资，1/4/9 不含 → 锁态。
    case 'pledge':
      return isFeatureLocked('pledge')
        ? (
          <ComingSoon
            feature="pledge"
            preview={lockedPreview('pledge')}
            onPreview={() => navigate('#pledge-preview')}
            onBack={() => goBack('#asset')}
          />
        )
        : <Pledge goBack={goBack} />;
    // 质押功能预览（2026-12-06）：锁定态下单独可达的只读试算页，不写任何数据
    case 'pledge-preview':
      return <Pledge goBack={goBack} preview />;
    case 'subscription-doc':
      return <SubscriptionDoc id={param} goBack={goBack} />;
    case 'entities':
      return <Entities goBack={goBack} />;
    case 'tax':
      return <TaxStatus goBack={goBack} />;
    // 帮助中心（2026-12-03）：高频自助答案；答不了再去在线客服
    case 'help':
      return <HelpCenter goBack={goBack} navigate={navigate} />;
    // 通用「敬请期待」落点（2026-12-03）：未开通功能从入口进来有统一解释
    case 'coming-soon': {
      const key = param || 'invite';
      return (
        <ComingSoon
          feature={key}
          preview={lockedPreview(key)}
          onPreview={key === 'pledge' ? () => navigate('#pledge-preview') : undefined}
          onBack={() => goBack('#profile')}
        />
      );
    }
    // 2026-11-24：个人信息收集清单（法务定稿披露页；COMPLIANCE_PATHS 白名单放行，见 guard.js）
    case 'privacy-list':
      return <PrivacyList goBack={goBack} />;
    case 'notifications':
      return <Notifications navigate={navigate} goBack={goBack} />;
    case 'support':
      return <Support navigate={navigate} goBack={goBack} />;
    case 'settings':
      return <Settings navigate={navigate} goBack={goBack} setToast={setToast} setIsLoggedIn={setIsLoggedIn} isLoggedIn={isLoggedIn} />;
    case 'security-center':
      return <SecurityCenter navigate={navigate} goBack={goBack} setToast={setToast} setIsLoggedIn={setIsLoggedIn} />;
    case 'change-email':
      return <ChangeEmail navigate={navigate} goBack={goBack} setToast={setToast} />;
    case 'profile':
      return <Profile navigate={navigate} goBack={goBack} setToast={setToast} isLoggedIn={isLoggedIn} />;
    case 'personal-info':
      return <PersonalInfo navigate={navigate} goBack={goBack} />;
    // KYC 流程页面（3 步：基本信息 → 证件上传 → 地址证明 + 提交后等待审核）
    // exitFlow：退出认证的统一出口（见 renderAppPageInner 顶部注释），不再用 goBack 冒充退出
    case 'kyc-start':
      return <KYCStart navigate={navigate} exitFlow={exitVerification} setIsLoggedIn={setIsLoggedIn} />;
    case 'kyc-id-upload':
      return <KYCIdUpload navigate={navigate} exitFlow={exitVerification} setIsLoggedIn={setIsLoggedIn} />;
    case 'kyc-address-proof':
      return <KYCAddressProof navigate={navigate} exitFlow={exitVerification} setIsLoggedIn={setIsLoggedIn} setToast={setToast} />;
    case 'kyc-submitted':
      return <KYCSubmitted navigate={navigate} goBack={goBack} />;
    case 'kyc-pi':
      return <KYCPI navigate={navigate} exitFlow={exitVerification} />;
    case 'pi-submitted':
      return <PISubmitted navigate={navigate} goBack={goBack} />;
    default:
      // 未知路径兜底落探索（路演 + 项目同一条滚动）
      return (
        <DiscoverFeed
          focus="events"
          navigate={navigate}
          replaceNavigate={replaceNavigate}
          goBack={goBack}
          setToast={setToast}
          isLoggedIn={isLoggedIn}
          embed={embed}
        />
      );
  }
}
