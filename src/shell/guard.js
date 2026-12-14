// 共享内核（2026-10-09 嵌入集团 APP 方案 · 方案A）：独立原型壳（App.jsx）与嵌入壳（embed/EmbedApp.jsx）
// 共用的路由解析与合规门控决策。单一事实源——改 KYC 规则只改这里，双壳自动同步。
// 注意：本模块只做「决策」，导航副作用（navigate/渲染 LoginPage）由调用方执行。

import { KYC_STATUS, PI_STATUS, getPiStatusForUser } from '../mock/data';
import { hiddenRedirectForAppPath } from '../mock/features';
import { PI_ROUTES } from '../lib/contentTier';

// hash 解析：#path/param/param2/param3?query（与 App.jsx 原实现逐字等价）
export function parseHash(hash) {
  // hash 里可能带 query string（如 #project/p3?reset=1），先剥离 ? 及后面的内容
  const h = (hash.replace(/^#/, '').split('?')[0]) || 'home';
  const parts = h.split('/');
  const path = parts[0];
  const param = parts[1] || null;
  // param2：二级参数（后台详情 URL 化 #admin/{module}/{id}，ADMIN_DESIGN_SYSTEM §六 D1）
  const param2 = parts[2] || null;
  // param3：三级参数（后台 tabs+详情 URL 化 #admin/{module}/{tab}/{id}，资金运营 2026-08-14）
  const param3 = parts[3] || null;
  // param4：四级参数（2026-11-17 委托业务合并页更正重录：#admin/mandate/trades/new/{原交易id}）
  const param4 = parts[4] || null;
  return { path, param, param2, param3, param4, full: h };
}

// KYC 流程路由（已通过用户重访时重定向走，#kyc-submitted 状态页例外）
export const KYC_PATHS = new Set([
  'kyc-start', 'kyc-id-upload', 'kyc-address-proof', 'kyc-submitted',
]);

// 合规门槛期白名单（2026-10-16 拍板「PI 认证通过才能浏览资讯」）：
// KYC 未过 / PI 未过的用户仅可访问认证流程页与个人页（退出登录用）
// security-center（2026-11-18）：安全中心内 GA/Passkey/改密等功能自带独立因子
// 验证矩阵（pk-add 另有 KYC gate），未认证态可达无合规敞口
export const COMPLIANCE_PATHS = new Set([
  'kyc-start', 'kyc-id-upload', 'kyc-address-proof', 'kyc-submitted',
  'kyc-pi', 'pi-submitted',
  'login', 'register', 'forgot-password', 'reset-password',
  'profile', 'security-center',
  // personal-info（2026-12-04 晚）：姓名 / 电邮与三道资格闸门（KYC / PI / 风险测评）的明细页。
  // 它是「我的」的子页，未认证用户也要能看自己的资料与状态，拦掉等于让人看不到自己在哪一步。
  'personal-info',
  // settings（2026-11-18）：删除账户模块自安全中心上移至账户设置页，Apple 5.1.1(v)
  // 删除入口对未完成认证账号（KYC0）必须可达；Settings 页 PI 卡已有 kycApproved 分态
  // 处理（未过不展示去认证入口，无超前引导），放行无合规敞口
  'settings',
  // privacy-list（2026-11-24）：个人信息收集清单——静态法务披露，零合规敞口（符合白名单
  // 既定判据「未认证态可达无合规敞口」）；「我的」页入口对未认证用户不可点击即弹走
  'privacy-list',
  // consult（2026-12-02）：立即咨询留资页——填姓名与联络方式，不涉份额、不涉资金，
  // 未认证（含 KYC0）用户同样是潜在咨询人；拦在这里等于把线索挡在门外
  'consult',
]);

// 门控决策（纯函数）——四层判定（2026-10-16 首期裁剪拍板）：
// ① 全站登录墙：游客一律 → LoginPage（2026-10-16 修复：不能放行 auth 页——renderAppPage
//    无 login case，放行会落 default 渲染资讯页打穿登录墙；register/forgot/reset 三页
//    由 App.jsx 在 renderPage 之前的早退分支承接，不经过本函数）
// ② KYC 层：未通过只能访问合规流程白名单（已提交过→状态页；未提交过→kyc-start，2026-09-18 分桶保留）
// ③ PI 层（新增，2026-10-16 拍板）：KYC 通过但 PI 非「已认证且未过期」→ 引导认证；
//    判定与 Profile badge 同源（getPiStatusForUser 含过期派生），审核中→pi-submitted 看状态，
//    未申报/被拒/过期→kyc-pi（REJECTED/EXPIRED 可重新提交，幂等检查在 data 层）
// ④ KYC 已通过重访 KYC 流程页 → 落 #events（2026-10-16 摘除 #assets；2026-12-10 路演排第一后落路演；
//    #kyc-submitted 例外，允许重访查看「认证已通过」结果）
// 返回：{ type:'login' } | { type:'redirect', to } | null（放行）
// user 必须传 data.js 模块级 currentUser（submitKyc 直接 mutate 它，永远是最新值，2026-09-18）

// ========== PI 浏览软门（2026-12-02 · 首期，默认关闭）==========
// 背景：项目已改成「投研档案 + 咨询由头」（2026-12-01），档案是公开研究内容；
// 硬门把 72 份档案锁在门外，等于把唯一不可替代的资产挡住，且审核中用户 1–3 天什么也看不到。
// 因此把 PI 层拆成两档：结构可见 / 资格内容锁定（见 components/PiLock.jsx）。
//
// 默认 false = 行为与 2026-10-16 拍板逐字节一致。RO 对「向 PI 未通过用户展示项目结构」
// 出书面口径后置 true；演示时可用 ?pibrowse=1 临时开启。
// 资金面（asset / mandate* / crypto* / 单据 / 申购赎回）永不进放行集合——软门只开资讯面。
export const PI_BROWSE_SOFT_GATE = false;

// 资讯面放行集合（探索两段 + 投资 + 我的可达页）。
// 判定判据：内容全部是公开研究或用户自有数据，无资金动作、无份额条款。
export const BROWSE_PATHS = new Set([
  'home',
  'events', 'event',
  'projects', 'project', 'favorites', 'compare', 'history', 'my-events',
  'search', 'invest', 'my-subscription',
  'insights', 'insight', 'sector',
  'about', 'notifications',
]);

/** URL 开关：?pibrowse=1（search 或 hash 内均可）。演示与验收用。 */
export function isSoftGateOpen() {
  if (PI_BROWSE_SOFT_GATE) return true;
  if (typeof window === 'undefined') return false;
  const s = `${window.location.search}${window.location.hash}`;
  return /[?&]pibrowse=1\b/.test(s);
}

// 游客可浏览集合（2026-12-02 拍板）：未登录也能看资讯面与入口页，动作层再拦。
// 判定与 PI 软门的 BROWSE_PATHS 不同：这里放的是「无身份也能读」的页面，
// profile / invest 为「放行 + 页内两态」（游客版我的、空态投资），不是整页公开。
export const PUBLIC_PATHS = new Set([
  'home',
  'events', 'event', 'projects', 'project', 'about',
  'profile', 'invest', 'settings',
  // 研究（2026-12-05）：赛道简报与观点是公开研究内容，游客可读；动作层仍由详情页拦截
  'insights', 'insight', 'sector',
  // 基金段（2026-12-10）：登录用户从探索进入；游客深链进来只看 PI 服务说明，不读产品与持仓。
  'funds',
  // consult（2026-12-02）：立即咨询留资页。游客是它的主要入口（探索页头胶囊），
  // 登录态也要能进——未认证用户同样可以问询，所以它同时在 COMPLIANCE_PATHS 里
  'consult',
  // PI 服务说明（2026-12-06）：基金 / 项目认购条款只向已确认 PI 提供；
  // 公开层不出现产品名，只留这一处服务说明与认证入口。
  'pi-services',
  // 自托管钱包（2026-12-10）：不强制登录、不要求 KYC；游客可直接创建钱包。
  // 放行同时绕过登录墙与 KYC 漏斗（下面 !isKycApproved 分支也读这个集合）。
  'wallet',
  // 受控文件阅读页（2026-12-14）：路由公开，身份与 PI 门控在页内判定。
  // 若在这里按登录/KYC 重定向，文件上下文会丢——用户被甩到认证页，不知道自己在看哪份文件。
  // 页面本身在未达标时不渲染正文（见 DocumentReader）。
  'doc',
  // RWA 落地页（2026-12-14）：服务介绍 + 留资，与 consult 同级。
  // 游客是它未来的主要流量来源（入口未定，先深链可达），不设 PI / KYC 门——拦的是申购，不是问询。
  'rwa',
]);

// 认证页：登录态不应停留（见下方 redirect 注释）
export const AUTH_PATHS = new Set(['login', 'register', 'forgot-password', 'reset-password']);

export function resolveGate({ path, param, isLoggedIn, user }) {
  if (!isLoggedIn) {
    // 游客只看公开层；profile / invest / settings 是「放行 + 页内两态」，
    // 页面自己 early return 游客分支，不能在这里整页放行资产数据。
    // 2026-12-14：探索的「基金」段对游客开放——段内只有一段服务说明（无产品名 / 净值 / 费率），
    // 四个页签才能对所有人一致。基金账户视图（#funds/holdings）仍是登录面：
    // 游客没有持仓，也没有可对账的东西。
    if (path === 'funds') return param === 'holdings' ? { type: 'login' } : null;
    // PI 路由深链（基金详情 / 申购 / 对比）落到服务说明页，不把陌生人先推到登录墙：
    // 那一步既无产品信息，也让「为什么看不到」无从解释。
    if (PI_ROUTES.has(path)) return { type: 'redirect', to: 'pi-services' };
    // login 仍返回 login（而不是放行）：renderPage 靠这个分支渲染登录页；
    // 放行会落 router 的 default，表现为「地址栏 #login、画面却是路演列表」。
    return PUBLIC_PATHS.has(path) ? null : { type: 'login' };
  }
  // 整体隐藏的功能（2026-12-05）：深链 / 历史记录按 features.js 的 redirectTo 落地。
  // 委托账户等仍回资产页；多主体与已下线的账户与设置回「我的」。
  const hiddenTo = hiddenRedirectForAppPath(path);
  if (hiddenTo) {
    return { type: 'redirect', to: hiddenTo };
  }
  const isKycApproved = user.kyc_status === KYC_STATUS.APPROVED;
  if (!isKycApproved) {
    // 2026-12-06：公开研究不再被 KYC 漏斗拦下。此前「游客能读、KYC 审核中的注册用户
    // 反而被整站重定向到认证页」是倒挂；KYC 只决定能不能看资金与账户数据。
    if (PUBLIC_PATHS.has(path) || COMPLIANCE_PATHS.has(path)) return null;
    const submittedStatuses = [
      KYC_STATUS.PENDING_REVIEW,
      KYC_STATUS.REJECTED,
      KYC_STATUS.REQUIRES_ACTION,
    ];
    return {
      type: 'redirect',
      to: submittedStatuses.includes(user.kyc_status) ? 'kyc-submitted' : 'kyc-start',
    };
  }
  // KYC 通过后：资金 / 账户 / 服务面全部放行；只有 PI 路由再按资格判定。
  // 这是「服务面不因 PI 过期被锁」的落点——持仓、对账单、赎回始终可达。
  if (PI_ROUTES.has(path)) {
    const pi = getPiStatusForUser(user.id);
    if (pi !== PI_STATUS.APPROVED) {
      // 不把未确认用户甩去认证流程页：先看服务说明（产品名不出现），
      // 再由页面按游客 / 未提交 / 审核中 / 过期给对应 CTA。
      return { type: 'redirect', to: 'pi-services' };
    }
  }
  if (KYC_PATHS.has(path) && path !== 'kyc-submitted') {
    return { type: 'redirect', to: 'home' };
  }
  // 已登录访问 auth 页（2026-12-02 实测）：renderAppPage 没有 login/register 等 case，
  // 放行会落到 default 渲染资讯页——表现为「地址栏是 #login，页面却是探索列表、底部菜单还消失」。
  // 登录态没有理由停在 auth 页，统一回首页（2026-12-15 兜底统一为默认落点）；
  // KYC/PI 未过的用户由下一轮判定接走。
  if (isLoggedIn && AUTH_PATHS.has(path)) {
    return { type: 'redirect', to: 'home' };
  }
  return null;
}
