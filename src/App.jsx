import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
// 登录四页为 AuthPages 具名导出，lazy 需转 default（未登录首帧才需要）
const LoginPage = lazy(() => import('./components/AuthPages').then(m => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./components/AuthPages').then(m => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('./components/AuthPages').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./components/AuthPages').then(m => ({ default: m.ResetPasswordPage })));
import BottomNav from './components/BottomNav';
import AdminSidebar from './components/AdminSidebar';

import TermsUpdateGate from './components/TermsUpdateGate';
import OnboardingGate from './components/OnboardingGate';
import AdminLogin from './admin/AdminLogin';
// 共享内核（2026-10-09 嵌入方案·方案A）：路由解析/合规门控决策/APP 端路由表提取至 shell/，
// 与嵌入壳（embed/EmbedApp.jsx）共用单一事实源；本文件仅保留独立原型壳职责（登录四页/admin/测试钩子）。
import { parseHash, resolveGate, PUBLIC_PATHS, AUTH_PATHS } from './shell/guard';
import './ui/tokens.css';
import './ui/chrome.css';
import { renderAppPage, PAGE_PREFETCH } from './shell/router';
import { useEdgeBackGesture } from './ui/edgeBack';

// 后台页面按需加载（2026-09-24 audit P2：后台 25 页拆出主包，首屏不下载后台代码）
// AdminLogin 保持静态引入：它是登录门（未登录首帧即渲染，不能等 chunk）
// 2026-10-16 首期裁剪：资金/交易/申购/投后 11 个后台页 lazy 与渲染分支摘除（文件保留）
const AdminHome = lazy(() => import('./admin/AdminHome'));
const AdminProjects = lazy(() => import('./admin/AdminProjects'));
const AdminEvents = lazy(() => import('./admin/AdminEvents'));
const AdminRegistrations = lazy(() => import('./admin/AdminRegistrations'));
const AdminMyClients = lazy(() => import('./admin/AdminMyClients'));
const AdminSubscriptions = lazy(() => import('./admin/AdminSubscriptions'));
const AdminProjectOrders = lazy(() => import('./admin/AdminProjectOrders'));
const AdminFundProducts = lazy(() => import('./admin/AdminFundProducts'));
const AdminFundTrades = lazy(() => import('./admin/AdminFundTrades'));
const AdminConvert = lazy(() => import('./admin/AdminConvert'));
const AdminCies = lazy(() => import('./admin/AdminCies'));
// 委托业务合并页（2026-11-17 IA 收敛）：4 个独立后台页收成 AdminMandate 一页三签，
// 协议台账并入账户签、特殊申购并入基金交易——旧整页组件不再被路由直接引用
const AdminMandate = lazy(() => import('./admin/AdminMandate'));
// 2026-11-20：日结/月报拆成独立菜单（周期性文档，不再塞进委托业务的签里）
const AdminMandateDaily = lazy(() => import('./admin/AdminMandateDaily'));
const AdminMandateMonthly = lazy(() => import('./admin/AdminMandateMonthly'));
// 2026-11-25：日结改为回算视图后，月结是唯一冻结的全账户凭证，出具独立成菜单
const AdminStatementIssue = lazy(() => import('./admin/AdminStatementIssue'));
const AdminFunds = lazy(() => import('./admin/AdminFunds'));
const AdminKYC = lazy(() => import('./admin/AdminKYC'));
const AdminPI = lazy(() => import('./admin/AdminPI'));
const AdminUsers = lazy(() => import('./admin/AdminUsers'));
const AdminAuditLogs = lazy(() => import('./admin/AdminAuditLogs'));
const AdminAdmins = lazy(() => import('./admin/AdminAdmins'));
const AdminRoles = lazy(() => import('./admin/AdminRoles'));
const AdminNotifications = lazy(() => import('./admin/AdminNotifications'));
const AdminSupport = lazy(() => import('./admin/AdminSupport'));
const AdminConfig = lazy(() => import('./admin/AdminConfig'));
const AdminFeatures = lazy(() => import('./admin/AdminFeatures'));
const AdminLeads = lazy(() => import('./admin/AdminLeads'));
const AdminCrypto = lazy(() => import('./admin/AdminCrypto'));
const AdminMaterialRequests = lazy(() => import('./admin/AdminMaterialRequests'));
// 研报管理（2026-12-14）：只做 PDF 上传/替换，供用户「发送到邮箱」作为附件。
const AdminInsights = lazy(() => import('./admin/AdminInsights'));
const AdminDocuments = lazy(() => import('./admin/AdminDocuments'));
const AdminPublish = lazy(() => import('./admin/AdminPublish'));
const PublishPreview = lazy(() => import('./pages/PublishPreview'));

import { KYC_STATUS, testAccounts, approveKyc, setMockCurrentUser, restoreKycStatus, currentUser as currentUserData, initState, resetSubscriptionForDemo, getRoleMenuKeys, termsState, resetUserSecurityDemo, resetDemoData, hasAgreedOnboarding } from './mock/data';
import { hiddenRedirectForAppPath, hiddenFeatureForAdminMenu } from './mock/features';
import { setWalletEntry } from './shell/walletEntry';

// 管理员登录落地（2026-08-20：独立欢迎首页；无 param 的 #admin 与旧链接 #admin/dashboard 均落 #admin/home）
const ADMIN_HOME = 'home';

// 登录记忆（2026-12-10 · P4）：只记一级页，不记详情与弹层——详情下次多半已失效。
// 重新打开（地址栏无 hash）时回到这里；带 hash 的深链与刷新一律尊重 URL。
const LAST_HOME_KEY = 'zhifu-last-home';
const HOME_TRACK = new Set(['home', 'projects', 'events', 'insights', 'funds', 'invest', 'asset', 'crypto']);

// 平板截图面（2026-12-07）：`?surface=tablet` 显式开启 iPad 版式，只给上架截图用。
// 桌面默认一律手机宽度（styles.css 的 html[data-surface='tablet'] 段），
// 不再用 `@media (min-width: 768px)` 推断——否则 1024 / 1440 的桌面窗口会被拉宽，
// 而底部导航、弹层、操作条仍是 430。属性写在 <html> 上，CSS 与截图脚本都读这一处。
function applySurfaceMode() {
  try {
    const url = `${window.location.search}${window.location.hash}`;
    if (/[?&]surface=tablet/.test(url)) document.documentElement.dataset.surface = 'tablet';
  } catch (e) { /* SSR / 隐私模式 */ }
}
applySurfaceMode();

// 调试用：URL 参数 ?visitor=1 或 hash 含 visitor 强制游客态
// localStorage 'mock-logged-in' 持久化 mock 状态
function getInitialLoggedIn() {
  const search = window.location.search;
  const hashStr = window.location.hash;
  if (search.includes('visitor=1') || hashStr.includes('visitor')) return false;
  try {
    const stored = localStorage.getItem('mock-logged-in');
    if (stored !== null) return stored === 'true';
  } catch (e) { /* SSR / 隐私模式 */ }
  return true;
}

export default function App() {
  // ?reset= 检测（同步，App 渲染前执行）：跳过 localStorage 恢复指定 subscription
  const _url = new URL(window.location.href);
  const _resetTarget = _url.searchParams.has('reset') ? (_url.searchParams.get('reset') || 's2') : null;

  // 持久化状态恢复：仅在首次渲染前执行一次（2026-08-10）
  const _initDone = useRef(false);
  if (!_initDone.current) {
    initState(_resetTarget);
    _initDone.current = true;
  }

  const [user, setUser] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(getInitialLoggedIn);
  const [hash, setHash] = useState(() => {
    const h = parseHash(window.location.hash);
    // 登录态直接打开认证页（2026-12-02）：renderAppPage 没有 login/register 等 case，
    // 放行会渲染资讯页——表现为「URL 是 #login，页面却是探索列表、底部菜单还没了」。
    // 首帧用 replaceState 落到首页（2026-12-14 四格底栏后默认落点），渲染期不再触发 hash 跳转。
    if (getInitialLoggedIn() && AUTH_PATHS.has(h.path)) {
      history.replaceState(null, '', '#home');
      return parseHash('#home');
    }
    // 赛道地图下线（2026-12-06）：旧深链首帧落回项目列表，不闪空白页。
    if (h.path === 'sector-map') {
      history.replaceState(null, '', '#projects');
      return parseHash('#projects');
    }
    // 整体隐藏的功能（2026-12-05）：首帧直入深链也要在渲染前落地，
    // 否则会先闪一帧被隐藏页面再被 resolveGate 重定向。落点由 features.redirectTo 决定。
    const hiddenTo = hiddenRedirectForAppPath(h.path);
    if (hiddenTo) {
      history.replaceState(null, '', `#${hiddenTo}`);
      return parseHash(`#${hiddenTo}`);
    }
    // 登录记忆（2026-12-10 · P4）：从桌面/主屏图标直接打开（地址栏没有 hash）时，
    // 回到上次停留的一级页——上次在 Web3 就进 Web3，在投资就进投资。
    // 只有「无 hash」才算重新打开；带 hash 的深链、刷新当前页都尊重 URL。
    if (!window.location.hash || window.location.hash === '#') {
      try {
        const last = localStorage.getItem(LAST_HOME_KEY);
        if (isLoggedIn && last && HOME_TRACK.has(last) && !hiddenRedirectForAppPath(last)) {
          history.replaceState(null, '', `#${last}`);
          return parseHash(`#${last}`);
        }
      } catch (e) { /* SSR / 隐私模式 */ }
      // 没有登录记忆（首次打开 / 游客）：默认落首页（2026-12-14 四格底栏）。
      history.replaceState(null, '', '#home');
      return parseHash('#home');
    }
    return h;
  });
  const [toast, setToast] = useState(null);
  const [currentUser, setCurrentUser] = useState(testAccounts.approved);

  // 登录记忆（2026-12-10）：每次停在一级页就记下来，作为下次「重新打开」的落点。
  useEffect(() => {
    if (!isLoggedIn) return;
    if (!HOME_TRACK.has(hash.path)) return;
    try { localStorage.setItem(LAST_HOME_KEY, hash.path); } catch (e) { /* 隐私模式 */ }
  }, [hash.path, isLoggedIn]);
  // ?reset= 触发后需要强制刷新页面树，ProjectDetail 等组件直接读 data.js 数组，mutate 后不会自动 re-render
  const [dataRefresh, setDataRefresh] = useState(0);
  // 条款重同意闸门确认后触发整树刷新（termsState.agreedVersion 已更新，闸门随之消失）
  const [, setTermsTick] = useState(0);

  // ?reset= 参数：演示专用，自动重置签署状态（2026-08-11）
  // 访问 #project/p3?reset=1 后自动将 s2 恢复为 allocated，URL 参数自动清理
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has('reset')) {
      const id = url.searchParams.get('reset') || 's2';
      resetSubscriptionForDemo(id);
      // 触发一次 dataRefresh 刷新，ProjectDetail 等直接读 data.js 的组件会 re-render
      setDataRefresh(r => r + 1);
      setTimeout(() => setToast('演示状态已重置，您可以重新体验签署流程'), 100);
      // 清理 URL 参数（replaceState 不产生历史记录）
      url.searchParams.delete('reset');
      history.replaceState(null, '', url.pathname + url.hash);
    }
  }, []);

  // 导航栈：记录「已离开的页面」（不含当前页），与浏览器历史自动同步（2026-08-07）
  // 用 ref 存储避免 React state 异步；逻辑由下方 hashchange effect 统一接管——
  // 新 hash == 栈顶 → 弹栈（页面内 goBack / 浏览器 back / 浏览器 forward 的统一入口）；
  // 否则 → 压入上一页（前进导航）。navigate 本身不手动压栈，全靠 hashchange 校正。
  const navStackRef = useRef([]);
  const lastHashRef = useRef(hash.full || 'home');
  // goBack 走 fallback（栈空）时的「返回语义」标记：hashchange 消费后即清。
  // fallback 跳转若被按前进压栈，深链直入详情→返回列表后子页残留在栈里，
  // 下次返回时「栈顶优先」弹回子页——列表⇄详情双返回键页成死循环
  // （#subscriptions⇄#my-subscription 实测复现，2026-10-19 修复）。
  const goBackFallbackRef = useRef(false);

  useEffect(() => {
    const onHashChange = () => {
      const newHash = parseHash(window.location.hash);
      const newFull = newHash.full || 'projects';
      const prevFull = lastHashRef.current;
      // 钱包环境来路（2026-12-13）：胶囊「投资」回进入前那一页，深链落首页（2026-12-15）。
      if (!String(prevFull).startsWith('wallet') && String(newFull).startsWith('wallet')) {
        setWalletEntry(prevFull ? `#${prevFull}` : '#home');
      }
      // 赛道地图下线（2026-12-06）：运行期旧深链同样落回项目列表。
      // replaceState 不触发 hashchange，所以这里手动 setHash。
      if (newHash.path === 'sector-map') {
        history.replaceState(null, '', '#projects');
        setHash(parseHash('#projects'));
        lastHashRef.current = 'projects';
        return;
      }
      setHash(newHash);
      if (newFull !== prevFull) {
        const stack = navStackRef.current;
        if (stack[stack.length - 1] === newFull) {
          // 返回：新 hash 是栈顶 → 弹栈
          navStackRef.current = stack.slice(0, -1);
        } else if (goBackFallbackRef.current) {
          // goBack fallback（返回语义）：不压栈，消费标记
          goBackFallbackRef.current = false;
        } else {
          // 前进：新导航 → 压入上一页
          navStackRef.current = [...stack, prevFull];
        }
        lastHashRef.current = newFull;
      }
    };
    window.addEventListener('hashchange', onHashChange);
    if (!window.location.hash || window.location.hash === '#') {
      window.location.hash = 'home';
    }
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // 首屏后空闲预取（2026-12-02 P0-1）：把一级页与详情模板的 chunk 提前拉好，
  // 切页时不再落到 Suspense 骨架。支持 Network Information API 的浏览器在省流/2G 下跳过
  // （iOS Safari 没有这个 API，恒定预取；requestIdleCallback 在 16.4 以下走 1200ms 定时器兜底）。
  useEffect(() => {
    const conn = navigator.connection;
    if (conn && (conn.saveData || /(^|-)2g$/.test(conn.effectiveType || ''))) return undefined;
    const run = () => PAGE_PREFETCH.forEach((load) => { load().catch(() => {}); });
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback.bind(window)
      : (cb) => window.setTimeout(cb, 1200);
    const cancel = window.cancelIdleCallback
      ? window.cancelIdleCallback.bind(window)
      : window.clearTimeout.bind(window);
    const id = idle(run, { timeout: 3000 });
    return () => cancel(id);
  }, []);

  // 按压态前提（2026-12-02 P0-2）：iOS Safari 只对「看起来可交互」的元素应用 :active，
  // 本项目大量列表卡是 div + onClick；没有这行空监听，chrome.css 里统一的按压规则在真机全部落空。
  useEffect(() => {
    const noop = () => {};
    document.addEventListener('touchstart', noop, { passive: true });
    return () => document.removeEventListener('touchstart', noop, { passive: true });
  }, []);

  useEffect(() => {
    // 滚动位置一律由应用决定（2026-12-10）：浏览器的同文档 hash 历史恢复会和
    // 「探索 feed 返回原位」打架——返回时常把位置重置到 0。设成 manual 后，
    // 普通页面仍由下面的 effect 回顶，探索 feed 由 DiscoverFeed 自己还原。
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  }, []);

  useEffect(() => {
    // 探索四段（路演 / 项目 / 研究 / 基金）是一条连续滚动，位置由 DiscoverFeed 自己管：
    // 切段、返回、深链落点都要求「停在原处」，统一回顶会把它们全部冲掉（2026-12-14）。
    if (hash.path === 'events' || hash.path === 'projects'
      || hash.path === 'insights' || hash.path === 'funds') return;
    window.scrollTo(0, 0);
  }, [hash]);

  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(t);
    }
  }, [toast]);

  const navigate = useCallback((h) => {
    window.location.hash = h;
  }, []);

  // 同页视图切换（如基金页「持仓 / 产品」两签）用 replace：不产生导航条目。
  // 用 navigate 会压栈，返回键先弹回另一个签而不是进入前那一页（2026-12-06）。
  // replaceState 不触发 hashchange，所以这里手动同步 hash 与导航栈游标。
  const replaceNavigate = useCallback((h) => {
    const target = h.startsWith('#') ? h : `#${h}`;
    if (parseHash(window.location.hash).full === parseHash(target).full) return;
    history.replaceState(null, '', target);
    const next = parseHash(target);
    setHash(next);
    lastHashRef.current = next.full || 'projects';
  }, []);

  // 返回上一页（原路径返回）。fallback = 栈空（深链直入/刷新）时的默认目标，
  // 即各页面原有的写死返回目标。栈非空时优先回栈顶（hashchange 自动弹栈）。
  // 2026-12-06：候选页必须「当前身份进得去」。门控重定向已改 replace（不再把被拦页记进栈），
  // 但登出 / 切账号 / KYC·PI 状态变化后旧栈项可能已不可达——弹到它只会再被门控弹走，
  // 表现为返回键点了没反应或页面之间死循环。这里逐层弹掉不可达项，再决定落点。
  const goBack = useCallback((fallback) => {
    const current = parseHash(window.location.hash).full || 'projects';
    const canEnter = (full) => {
      if (!full || full === current) return false;
      const target = parseHash(`#${full}`);
      // 发布预览靠一次性 token 渲染，不在导航栈语义内；赛道地图已下线（旧深链落项目列表）
      if (target.path === 'publish-preview' || target.path === 'sector-map') return false;
      // 游客态认证页（登录 / 注册 / 找回 / 重置）由 App 早退分支或门控直接渲染，
      // resolveGate 对它们只会给「要登录」——放行，否则返回会跳过登录页（忘记密码 → 探索）。
      if (!isLoggedIn && AUTH_PATHS.has(target.path)) return true;
      return !resolveGate({ path: target.path, param: target.param, isLoggedIn, user: currentUserData });
    };
    const stack = [...navStackRef.current];
    let target = '';
    while (stack.length) {
      const candidate = stack[stack.length - 1];
      if (!canEnter(candidate)) { stack.pop(); continue; }
      target = candidate;
      break;
    }
    if (!target) {
      // 兜底也要过门控：#profile 对游客与 KYC/PI 未过用户恒可达，作为最后落点
      const fb = String(fallback || '').replace(/^#/, '');
      target = canEnter(fb) ? fb : (canEnter('profile') ? 'profile' : '');
      // 兜底页就是当前页（无处可去）时保持原样，不构造自跳转
      if (!target) { navStackRef.current = stack; return; }
      goBackFallbackRef.current = true;
    }
    // 已弹掉的不可达项先落盘；选中的栈顶保留，交给 hashchange 统一弹栈
    navStackRef.current = stack;
    if (target !== current) window.location.hash = target;
  }, [isLoggedIn]);

  const isAdmin = hash.path === 'admin';
  const isInIframe = window.parent !== window;

  // 桌面演示手势（2026-12-02）：鼠标从左边缘横拖触发返回，仅 mouse，真机仍走系统手势
  useEdgeBackGesture(goBack);

  // hook 9 提前到此：所有 hooks 必须在任何条件返回之前调用
  useEffect(() => {
    if (isInIframe) {
      import('./demo-mode');
    }
  }, [isInIframe]);

  // hook 10：暴露控制台调试函数（mock 阶段专用，不动产品逻辑）
  useEffect(() => {
    window.__setMockLoggedIn = (v) => {
      const next = !!v;
      setIsLoggedIn(next);
      try { localStorage.setItem('mock-logged-in', String(next)); } catch (e) {}
    };
    window.__resetMockLogin = () => {
      try { localStorage.removeItem('mock-logged-in'); } catch (e) {}
      setIsLoggedIn(true);
      setCurrentUser(testAccounts.approved);
      setMockCurrentUser(testAccounts.approved);  // 桥梁同步（此前缺失：data.js currentUser 残留上一账号）
    };
    // 演示/测试重置（2026-12-02）：清本机业务数据回种子、保留语言与登录态。
    // UI 入口（#demo 演示工具页）已整页删除——重置只在控制台用，不占客户界面。
    window.__resetDemo = () => {
      const res = resetDemoData();
      if (res.ok) window.location.reload();
      return res;
    };
    // 测试账号登录函数（演示通道：豁免 2FA。approved=u1 有 GA+Passkey / pending=u2 仅邮箱 KYC0 / pep=u3 邮箱+人脸 KYC1，PI 未认证→落 kyc-pi 体验认证流）
    window.__loginWithTestAccount = (type) => {
      const account = type === 'approved' ? testAccounts.approved : type === 'pep' ? testAccounts.pep : testAccounts.pending;
      setCurrentUser(account);
      setMockCurrentUser(account);
      // 2026-09-20：从提交记录回读 KYC 状态（testAccounts 预设刷新即重置，与 kycSubmissions 快照脱节）
      if (type !== 'approved') restoreKycStatus(account.id);
      setIsLoggedIn(true);
      // 落地页按恢复后的状态分桶（与门控 L394 逻辑一致）：已提交三态 → 状态页，未提交 → 流程入口
      const submittedStatuses = [
        KYC_STATUS.PENDING_REVIEW,
        KYC_STATUS.REJECTED,
        KYC_STATUS.REQUIRES_ACTION,
      ];
      if (account.kyc_status === KYC_STATUS.APPROVED) {
        // 2026-12-06 内容分级：KYC 通过后的落点不再取决于 PI 是否通过。
        // 公开研究对所有身份开放；未确认 PI 的用户在项目交易层看到锁定卡，
        // 点基金等 PI 路由时由路由层落 #pi-services。演示账号 u3（KYC 已过、PI 未认证）
        // 因此能直接看到「研究公开 / 交易锁定」的真实形态，而不是被甩去认证流程页。
        navigate('home');
      } else if (submittedStatuses.includes(account.kyc_status)) {
        navigate('kyc-submitted');
      } else {
        navigate('kyc-start');
      }
    };
    // 管理员审批 KYC（Mock 测试用）
    window.__approveKyc = () => {
      approveKyc();
      setCurrentUser({ ...currentUser });
    };
    // 重置订阅到 allocated 状态（演示签署流程用，刷新后可重新体验）
    window.__resetSubscription = (id) => {
      resetSubscriptionForDemo(id || 's2');
    };
    // 2FA 演示重置：恢复被紧急登录/测试改动的安全档案（解绑的 GA/Passkey、冻结、中间态）
    window.__reset2faDemo = (userId) => {
      const res = resetUserSecurityDemo(userId);
      setCurrentUser(u => ({ ...u }));
      return res;
    };
    return () => {
      delete window.__setMockLoggedIn;
      delete window.__resetMockLogin;
      delete window.__loginWithTestAccount;
      delete window.__approveKyc;
      delete window.__resetSubscription;
      delete window.__reset2faDemo;
    };
  }, []);

  // 管理员登录状态（localStorage 持久化，mock 阶段）
  const [adminUser, setAdminUser] = useState(() => {
    try {
      const raw = localStorage.getItem('zhifu-admin-login');
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  });

  // 管理员子路径（顶层计算供 admin 分支使用）：
  // 独立欢迎首页后无 param 的 #admin 落 #admin/home；旧链接 #admin/dashboard 兼容跳首页
  const adminSubPath = hash.path === 'admin'
    ? (!hash.param || hash.param === 'dashboard' ? ADMIN_HOME : hash.param)
    : null;

  if (!isLoggedIn && ['register', 'forgot-password', 'reset-password'].includes(hash.path)) {
    const authProps = { navigate, goBack, setIsLoggedIn, setUser, setToast };
    const authPage = (() => {
      switch (hash.path) {
        case 'register': return <RegisterPage {...authProps} />;
        case 'forgot-password': return <ForgotPasswordPage {...authProps} />;
        case 'reset-password': return <ResetPasswordPage {...authProps} />;
        default: return null;
      }
    })();
    return (
      <div className="app-container">
        {authPage}
        {toast && <div className="toast toast-success hb-toast">{toast}</div>}
      </div>
    );
  }

  const handleAdminLogin = (admin) => {
    setAdminUser(admin);
    try { localStorage.setItem('zhifu-admin-login', JSON.stringify(admin)); } catch (e) {}
    // 登录直达独立欢迎首页（2026-08-20），业务模块从左侧菜单进入
    window.location.hash = `#admin/${ADMIN_HOME}`;
  };

  const handleAdminLogout = () => {
    setAdminUser(null);
    try { localStorage.removeItem('zhifu-admin-login'); } catch (e) {}
    window.location.hash = '#admin/login';
  };

  if (isAdmin) {
    // 独立欢迎首页 2026-08-20：无 param 的 #admin 落 #admin/home；旧链接 #admin/dashboard 兼容跳首页
    const subPath = adminSubPath;
    // 未登录管理员访问后台 → 强制到登录页
    if (!adminUser) {
      if (subPath !== 'login') {
        // 直接渲染登录页（避免副作用循环）
      }
      return (
        <AdminLogin onLogin={handleAdminLogin} onBack={() => goBack('#projects')} />
      );
    }
    // 路由守卫（2026-08-24 · 角色权限管理配套）：此前权限只挡侧边栏菜单不挡 URL，直敲 hash 可越权进无权模块。
    // 与 getRoleMenuKeys 同源校验；越权/未知路由（含已登录访问 #admin/login 的历史空白页问题）一律渲染欢迎首页，
    // 不做副作用重定向（与上方未登录处理同款模式）。
    // 旧深链归一（2026-11-17 IA 收敛，渲染期纯计算、不改 hash、无导航副作用——与守卫「不做副作用重定向」同约束）：
    // #admin/mandate-accounts/{id} → #admin/mandate/accounts/{id}；#admin/special-subs/{id} → #admin/fund-trades/special/{id}。
    // 协议旧深链 #admin/mandate-agreements/{id} 落协议签（协议抽屉已组件 state 化，不再占 URL）。
    // 2026-11-20：日结/月报已拆成独立菜单，旧 #admin/mandate/daily|monthly 深链在渲染期归一，
    // 侧边栏高亮跟着落到新菜单（不改 hash，避免守卫副作用）。
    const mandateSplit = subPath === 'mandate' && ['daily', 'monthly', 'reports'].includes(hash.param2)
      ? `mandate-${hash.param2 === 'reports' ? 'daily' : hash.param2}`
      : null;
    const ADMIN_ROUTE_ALIAS = {
      'mandate-agreements': { sub: 'mandate', tab: 'agreements' },
      'mandate-accounts': { sub: 'mandate', tab: 'accounts' },
      'mandate-trades': { sub: 'mandate', tab: 'trades' },
      'mandate-reports': { sub: 'mandate-daily' },
      'special-subs': { sub: 'fund-trades', tab: 'special' },
    };
    const legacyRoute = ADMIN_ROUTE_ALIAS[subPath];
    const effSubRaw = mandateSplit || (legacyRoute ? legacyRoute.sub : subPath);
    const effTab = mandateSplit
      ? null
      : legacyRoute
        ? (subPath === 'special-subs' ? 'special' : legacyRoute.tab)
        : hash.param2;
    const effDetail = mandateSplit
      ? hash.param3
      : legacyRoute
        ? (subPath === 'mandate-agreements' ? null : hash.param2)
        : hash.param3;
    const effP4 = legacyRoute ? (subPath === 'mandate-trades' ? hash.param3 : null) : hash.param4;

    const allowedMenus = getRoleMenuKeys(adminUser.role);
    // 隐藏功能的后台路由不因角色权限放行（2026-12-05 · 委托账户）：
    // 深链 / 旧别名统一落欢迎首页，与侧边栏菜单的过滤同源（mock/features.js）。
    const subAllowed = effSubRaw === 'home'
      || (allowedMenus.includes(effSubRaw) && !hiddenFeatureForAdminMenu(effSubRaw));
    const effectiveSub = subAllowed ? effSubRaw : ADMIN_HOME;
    return (
      <div className="admin-layout">
        <AdminSidebar current={effectiveSub} onNavigate={navigate} admin={adminUser} onLogout={handleAdminLogout} />
        <main className="admin-content">
          <ErrorBoundary>
            <Suspense fallback={<div className="admin-lazy-loading">加载中…</div>}>
            {effectiveSub === 'home' && <AdminHome admin={adminUser} />}
            {effectiveSub === 'projects' && <AdminProjects navigate={navigate} admin={adminUser} />}
            {effectiveSub === 'insights' && <AdminInsights admin={adminUser} />}
            {effectiveSub === 'documents' && <AdminDocuments admin={adminUser} />}
            {effectiveSub === 'events' && <AdminEvents navigate={navigate} admin={adminUser} />}
            {effectiveSub === 'registrations' && <AdminRegistrations admin={adminUser} />}
            {effectiveSub === 'my-clients' && <AdminMyClients navigate={navigate} detailId={hash.param2} admin={adminUser} />}
            {effectiveSub === 'subscriptions' && <AdminSubscriptions navigate={navigate} detailId={hash.param2} admin={adminUser} />}
            {/* 项目认购（2026-12-05）：与问卷记录分开——有签名、有在途金额、有确权/退款两条终态。
                渲染分支必须把 navigate/detailId 传全，否则点行只改 hash、抽屉永远打不开（10-28 教训） */}
            {effectiveSub === 'project-orders' && <AdminProjectOrders navigate={navigate} detailId={hash.param2} admin={adminUser} />}
            {/* 基金产品：抽屉走 param2（#admin/fund-products/{id}）。
                2026-10-28 教训：渲染分支必须把 navigate/detailId 传全——少传不报错、功能静默失效 */}
            {effectiveSub === 'fund-products' && <AdminFundProducts admin={adminUser} detailId={hash.param2} navigate={navigate} />}
            {effectiveSub === 'convert' && <AdminConvert admin={adminUser} />}
            {effectiveSub === 'cies' && <AdminCies admin={adminUser} />}
            {effectiveSub === 'fund-trades' && (
              <AdminFundTrades
                admin={adminUser}
                tab={effTab}
                // 订单抽屉深链 #admin/fund-trades/{orderId} 走 param2；
                // 特殊申购签深链 #admin/fund-trades/special/{approvalId} 时 param3 才是单据 id
                detailId={effTab === 'special' ? effDetail : hash.param2}
                navigate={navigate}
              />
            )}
            {/* 委托业务（2026-11-17 IA 收敛）：tab 走 param2、抽屉走 param3（#admin/mandate/{tab}/{id}）；
                更正重录 #admin/mandate/trades/new/{原交易id} 用 param4。
                教训沿用：渲染分支必须把 navigate/tab/detailId 传全——少传不报错、动作静默失效 */}
            {effectiveSub === 'mandate' && (
              <AdminMandate admin={adminUser} tab={effTab} detailId={effDetail} correctionOf={effP4} navigate={navigate} />
            )}
            {/* 2026-11-20：日结/月报独立菜单。旧 #admin/mandate/daily/{id} 的 id 在 param3，
                新 #admin/mandate-daily/{id} 的 id 在 param2——两处都要传全，少传不报错但抽屉打不开 */}
            {effectiveSub === 'mandate-daily' && (
              <AdminMandateDaily
                admin={adminUser}
                detailId={mandateSplit ? hash.param3 : hash.param2}
                navigate={navigate}
              />
            )}
            {effectiveSub === 'mandate-monthly' && <AdminMandateMonthly admin={adminUser} />}
            {effectiveSub === 'statement-issue' && <AdminStatementIssue admin={adminUser} />}
            {/* 资金审核：tab 走 param2、抽屉走 param3（#admin/funds/{tab}/{id}）；
                2026-10-28 修复：此前只渲染 <AdminFunds /> 未透传 navigate/tab/detailId，
                导致点行只改 hash、抽屉永远打不开 → 整个核销动作不可达 */}
            {effectiveSub === 'funds' && <AdminFunds navigate={navigate} tab={hash.param2} detailId={hash.param3} admin={adminUser} />}
            {effectiveSub === 'kyc' && <AdminKYC navigate={navigate} detailId={hash.param2} admin={adminUser} />}
            {effectiveSub === 'pi' && <AdminPI navigate={navigate} detailId={hash.param2} admin={adminUser} />}
            {/* 2026-10-16 口径修订：申购记录恢复（意向收集链）；funds/transactions/transaction-monitor/
                large-tx/anomaly/str/edd/dividends/spvs/exits 10 个资金/投后渲染分支保持摘除——越权直敲
                由 getRoleMenuKeys 过滤（VALID_MENU_KEYS）落欢迎首页兜底 */}
            {effectiveSub === 'users' && <AdminUsers navigate={navigate} detailId={hash.param2} admin={adminUser} />}
            {effectiveSub === 'audit' && <AdminAuditLogs />}
            {effectiveSub === 'roles' && <AdminRoles admin={adminUser} />}
            {effectiveSub === 'admins' && <AdminAdmins admin={adminUser} />}
            {effectiveSub === 'broadcast' && <AdminNotifications admin={adminUser} />}
            {effectiveSub === 'messages' && <AdminSupport admin={adminUser} detailId={hash.param2} navigate={navigate} />}
            {effectiveSub === 'features' && <AdminFeatures admin={adminUser} />}
            {effectiveSub === 'config' && <AdminConfig admin={adminUser} />}
            {effectiveSub === 'leads' && <AdminLeads admin={adminUser} />}
            {effectiveSub === 'crypto' && <AdminCrypto admin={adminUser} />}
            {effectiveSub === 'material-requests' && <AdminMaterialRequests admin={adminUser} />}
            {/* 发布审批中心（2026-11-27 本地闭环）：审批动作在抽屉（法务审阅 → RO 签发即发布），super 另有回滚/重置 */}
            {effectiveSub === 'publish' && <AdminPublish admin={adminUser} navigate={navigate} />}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    );
  }

  // 门控决策与 APP 端路由表已提取至 shell/guard.js + shell/router.jsx（2026-10-09 嵌入方案·方案A），
  // 与嵌入壳共用单一事实源；此处仅执行决策结果（渲染 LoginPage / 执行导航副作用）。
  const renderPage = () => {
    // 发布审批只读预览（2026-11-27）：审批人从「发布审批」抽屉新 tab 打开，无投资人登录态，
    // 绕过全站登录墙（token 一次性/限时/绑定版本，校验失败在页内分态呈现）
    if (hash.path === 'publish-preview') {
      return <PublishPreview token={hash.param} />;
    }
    const gate = resolveGate({ path: hash.path, param: hash.param, isLoggedIn, user: currentUserData });
    if (gate?.type === 'login') {
      // 游客门控（2026-12-06）：URL 真正落地成 #login?from=<被拦页>——
      // 此前只把页面渲染成登录页、地址栏仍停在 #crypto/#asset，返回键无从知道来处。
      // replace 不产生历史条目、不压栈；from 供 finishLogin 登录成功后回原页。
      if (hash.path !== 'login') {
        replaceNavigate(`#login?from=${encodeURIComponent(`#${hash.full}`)}`);
      }
      return <LoginPage navigate={navigate} setIsLoggedIn={setIsLoggedIn} setUser={setUser} setToast={setToast} goBack={goBack} />;
    }
    if (gate?.type === 'redirect') {
      // 门控重定向一律 replace（2026-12-06）：用 navigate 会把被拦页压进「上一页」，
      // 返回时又被门控弹回来（#asset ⇄ #kyc-submitted 实测死循环）。replace 后
      // 用户真正来处仍留在栈顶，返回键回到进入被拦页之前的那一页。
      replaceNavigate(`#${gate.to}`);
      return null;
    }
    return renderAppPage(hash.path, hash.param, { navigate, replaceNavigate, goBack, setToast, isLoggedIn, setIsLoggedIn, param2: hash.param2, param3: hash.param3 });
  };

  // 2026-12-05 三格：探索（项目/路演/研究）/ 投资 / 资产。
  // 基金撤出底栏，收进资产页「基金持仓」卡；#funds 降为二级页（隐藏底栏、左上返回资产）。
  const TOP_LEVEL_PAGES = ['home', 'events', 'projects', 'insights', 'funds', 'invest', 'asset'];
  // 2026-12-14：探索四段都是一级页；唯一例外是基金账户视图 #funds/holdings——
  // 它是财富页「持仓明细」的二级页，带返回、不挂底栏。
  const isTopLevel = TOP_LEVEL_PAGES.includes(hash.path)
    && !(hash.path === 'funds' && hash.param === 'holdings');
  // 联动决定 BottomNav 显示 + .app-content 72px 留白（避免游客态 TopLevel 出现死间距）
  // 游客也可在公开页（探索 / 投资 / 我的）看到 Tab，否则进了探索页切不动
  const showBottomNav = isTopLevel && (isLoggedIn || PUBLIC_PATHS.has(hash.path));

  return (
    <div className="app-container">
      <div className={`app-content${showBottomNav ? '' : ' no-bottom-pad'}`}>
        <ErrorBoundary>
          <Suspense fallback={(
            <div className="hb-skel" aria-hidden="true">
              <div className="hb-skel-hero" />
              <div className="hb-skel-row" />
              <div className="hb-skel-row" />
              <div className="hb-skel-row" />
            </div>
          )}>
            {renderPage()}
          </Suspense>
        </ErrorBoundary>
      </div>
      {showBottomNav && <BottomNav current={hash.path} onNavigate={navigate} />}
      {toast && <div className="toast toast-success hb-toast">{toast}</div>}
      {/* 条款更新重同意闸门（2026-09-15 · 对齐公司实践：版本升级后登录弹窗，重新勾选后方可继续） */}
      {isLoggedIn && termsState.agreedVersion !== termsState.currentVersion && (
        <TermsUpdateGate onAgreed={() => setTermsTick(t => t + 1)} />
      )}
      {/* 开户协议闸门（2026-10-15 · UC 对齐）：KYC 通过后首次进 APP 签署基金业务协议（三件套），
          注册环节已零协议勾选；判定读 data.js 单例，签署后 agreementRecords 持久化，闸门随之消失 */}
      {isLoggedIn
        && currentUserData.kyc_status === KYC_STATUS.APPROVED
        && !hasAgreedOnboarding() && (
        <OnboardingGate
          onAgreed={() => setTermsTick(t => t + 1)}
          onDecline={() => { setIsLoggedIn(false); navigate('#login'); }}
        />
      )}
    </div>
  );
}
