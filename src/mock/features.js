// 功能开关 / 能力注册表（2026-12-03 建，2026-12-16 按第一性原理收口）
//
// 状态（三态）：
//   live   —— 可用，入口与动作都正常；
//   locked —— 可见但不可用：入口保留，点进去统一落「即将上线」锁态（对外「即将开放」信号）；
//   hidden —— 不展示：入口不渲染、深链按 redirectTo 收口、动作在数据层被拒绝。
//
// 能力（capability）不是页面：一个 key 管它名下的全部 appPaths / 入口 / 动作 / 后台菜单。
// 牌照类能力（licenseGated）加两条规则：
//   1. 依赖降级：requires 里的基础能力状态更低时，依赖项的有效状态被压到同档或更低
//      （hidden < locked < live）。如 crypto 隐藏时 convert / vatp 不能 live 也不能透出信号。
//   2. 上架兜底：featureStoreConfig.storeSafeAllHidden 为 true 时，所有牌照类能力一律
//      按 hidden 生效，覆盖单功能设置（提交应用市场 / 牌照突发情况的统一收口）。
//
// 纪律：一处定义，入口、路由、详情、数据动作都读这里。页面里不要再写死布尔，
// 也不要各自组合 isFeatureLocked / isFeatureHidden——统一走 featureState / featureEntry /
// hiddenRedirectForAppPath / lockedFeatureForAppPath。
// 依据：docs/decisions/会议纪要-2026-12-03.md 第五节 P2；2026-12-16 能力开关口径。
import { featureOverrides, featureStoreConfig } from './featureStore';
export const FEATURE_STATE = {
  LIVE: 'live',
  LOCKED: 'locked',
  HIDDEN: 'hidden',
};
const STATE_RANK = {
  [FEATURE_STATE.HIDDEN]: 0,
  [FEATURE_STATE.LOCKED]: 1,
  [FEATURE_STATE.LIVE]: 2,
};
export const FEATURES = {
  // 委托账户（2026-12-05）：先整体隐藏。入口、路由、后台菜单/配置一并下线；
  // 页面、数据、后台表单全部保留，把 state 改回 live 即恢复（不删代码）。
  // appPaths / adminMenus / configTabs = 一处定义隐藏时要收口的全部入口。
  mandate: {
    state: FEATURE_STATE.HIDDEN,
    title: '委托账户',
    note: '',
    appPaths: [
      'mandate-detail', 'mandate-withdraw', 'mandate-trades', 'mandate-advice',
      'mandate-statements', 'mandate-report', 'mandate-agreement', 'mandate-holdings', 'mandate-cash',
    ],
    adminMenus: ['mandate', 'mandate-daily', 'mandate-monthly'],
    configTabs: ['mandate'],
  },
  // 数字资产（托管账户，2026-12-16 起为牌照类能力）：老板要求 Web3 作为正式入口，不再挂「即将上线」。
  // 首次进入仍由路由层的 DigitalAssetBoundary 弹开通确认。
  // 回退：后台「隐藏」→ 入口与数币签全收；「即将开放」→ 入口保留落 ComingSoon / 资金页空态预告。
  crypto: {
    state: FEATURE_STATE.LIVE,
    licenseGated: true,
    title: '数字资产',
    note: '数字资产托管服务即将开放，敬请期待。',
    appPaths: ['crypto', 'crypto-deposit', 'crypto-withdraw', 'crypto-addresses', 'crypto-records', 'crypto-map'],
    redirectTo: 'asset',
  },
  // 自托管钱包（2026-12-10）：Web3 环境的落点。体验稿，不接外部系统；
  // 登录 / 多端同步 / 设备鉴权 / DApp 连接不做，行情与 AML 用本地数据展示。
  wallet: {
    state: FEATURE_STATE.LIVE,
    licenseGated: true,
    title: '钱包',
    note: '',
    appPaths: ['wallet'],
    redirectTo: 'home',
    adminMenus: [],
  },
  // 换汇（2026-12-06 接回）：老板 08-19 定口径——人工在银行内处理，不承诺时效与汇率。
  // 路由 / 数据层 / 资金明细收单三处已补齐，入口在资金页宫格。
  fx: {
    state: FEATURE_STATE.LIVE,
    title: '换汇',
    note: '',
  },
  // 邀请：注册页只有「推荐人」归因字段，没有独立的邀请页与奖励。
  // 2026-12-05：入口下线（我的页不再挂「即将上线」行）——奖励结构未定前，
  // 按成交返利会落进招揽 / 诱导；开闸时改回 locked + live 入口。
  invite: {
    state: FEATURE_STATE.HIDDEN,
    title: '邀请好友',
    note: '邀请功能即将开放，敬请期待。',
  },
  // 路演回放：项目详情里的「回放」因空壳被撤，等有内容再开。
  replay: {
    state: FEATURE_STATE.LOCKED,
    title: '路演回放',
    note: '路演回放即将开放，敬请期待。',
  },
  // 资产总览（2026-12-07 重新上线）：只做平台内资产（现金 + 基金 + 项目），
  // 回答财富页与资金页都回答不了的问题：合起来多少、多久能调动、分布与收益来源。
  // 外部自报资产仍不做（2026-12-05 的下线理由成立），数据层 externalAssets 保留；
  // 标题因此从「全景财富」改为「资产总览」——「全景」暗示含外部，名不副实。
  wealth: {
    state: FEATURE_STATE.LIVE,
    title: '资产总览',
    note: '',
    appPaths: ['wealth-overview'],
    redirectTo: 'invest',
  },
  // 多主体账户（2026-12-05 下线）：一个登录聚合个人 / BVI / 家族信托的只读视图。
  // 牌照覆盖公司/信托类 PI，但当前只有个人 KYC，缺 KYB、主体权限与后台主体账户模块；
  // 页面与种子保留，二期按「主体开户」立项。深链回「我的」，不落资产页。
  entities: {
    state: FEATURE_STATE.HIDDEN,
    title: '多主体账户',
    note: '',
    appPaths: ['entities'],
    redirectTo: 'profile',
  },
  // 账户与设置（2026-12-05 下线）：帮助 / 设定 / 关于已回「我的」，税务并入个人信息。
  // 页面删除，仅留深链兜底，避免 #account-settings 落到默认路演页。
  accountSettings: {
    state: FEATURE_STATE.HIDDEN,
    title: '账户与设置',
    note: '',
    appPaths: ['account-settings'],
    redirectTo: 'profile',
  },
  // 专属服务（2026-12-05 下线）：页面只剩目录，深链落「我的」。
  services: {
    state: FEATURE_STATE.HIDDEN,
    title: '专属服务',
    note: '',
    appPaths: ['services'],
    redirectTo: 'profile',
  },
  // 待办页（2026-12-05 下线）：待办里多数是「等平台」的状态，不是用户动作；
  // 动作类提示留在拦截点（申购 / 认购 / 认证），等待类留在财富页与业务页。
  // 深链落「我的」，避免 #tasks 落到默认路演页。
  tasks: {
    state: FEATURE_STATE.HIDDEN,
    title: '待办中心',
    note: '',
    appPaths: ['tasks'],
    redirectTo: 'profile',
  },
  // 数法转换（2026-12-10，牌照类）：数币 ↔ 法币双向通道；依赖托管数币账户。
  convert: {
    state: FEATURE_STATE.LIVE,
    licenseGated: true,
    requires: ['crypto'],
    title: '数法转换',
    note: '双向报价、冻结、复核、执行与回执。',
    appPaths: ['convert', 'convert-records', 'convert-detail'],
    adminMenus: ['convert'],
  },
  // 数币法币通道（2026-12-15 定稿，牌照类）：基于集团 VATP 牌照假设的演示形态——
  // ① 充币到账自动兑换（授权后）；② 提币页「提到银行账户」直出认证银行户口；③ 法币出金页「转数币出金」。
  // 依赖托管数币账户（充币 / 数币出金都需要托管账户存在）。
  vatp: {
    state: FEATURE_STATE.LIVE,
    licenseGated: true,
    requires: ['crypto'],
    title: '数币法币通道',
    note: '充币自动兑换、提币到银行户口与法币转数币出金。',
    appPaths: ['crypto-cashout'],
    redirectTo: 'crypto-withdraw',
  },
  // 投资移民配套（2026-12-10 立；2026-12-15 收敛）：平台不开设指定账户——
  // 只出本平台资产与交易的证明文件（平台资产证明 / 交易记录 / 资金流水）。
  cies: {
    state: FEATURE_STATE.LIVE,
    title: '投资移民配套',
    note: '本平台资产与交易证明：平台资产证明、交易记录与资金流水。',
    appPaths: ['cies', 'cies-doc'],
    adminMenus: ['cies'],
  },
  // RWA 代幣化落地頁（2026-12-14）：公開留資頁（#rwa），本期先不掛對外入口，深鏈可達。
  // locked 落統一 ComingSoon；hidden 深鏈由 hiddenRedirectForAppPath 回落首頁。
  rwa: {
    state: FEATURE_STATE.LIVE,
    title: 'RWA 代币化',
    note: '代币化路径咨询与机构对接。',
    appPaths: ['rwa'],
    redirectTo: 'home',
  },
  // 质押额度（2026-12-05 锁态）：形态属 SFC 第 8 类「证券保证金融资」，
  // 1/4/9 类不含。页面与数据保留，等牌照或持牌合作方确定后再开。
  pledge: {
    state: FEATURE_STATE.LOCKED,
    title: '质押额度',
    note: '融资服务即将开放，敬请期待。',
  },
};
// 数字资产本地演示开关（2026-12-05）：`npm run dev` 默认开；需要在预览环境临时开时加 ?crypto=1。
// 管理员显式覆盖（featureOverrides）与上架兜底（storeSafeAllHidden）优先于本地演示开关。
function cryptoDemoOpen() {
  try {
    if (import.meta.env && import.meta.env.DEV) return true;
  } catch {
    // node 直连等非 Vite 环境：没有 import.meta.env，走 URL 开关
  }
  if (typeof window === 'undefined') return false;
  const s = `${window.location.search}${window.location.hash}`;
  return /[?&]crypto=1\b/.test(s);
}
function rawState(key) {
  const override = featureOverrides[key];
  if (override === FEATURE_STATE.LIVE || override === FEATURE_STATE.LOCKED || override === FEATURE_STATE.HIDDEN) {
    return override;
  }
  if (key === 'crypto' && cryptoDemoOpen()) return FEATURE_STATE.LIVE;
  return FEATURES[key]?.state || FEATURE_STATE.HIDDEN;
}
function effectiveStateInfo(key, seen) {
  const meta = FEATURES[key];
  if (!meta) return { state: FEATURE_STATE.HIDDEN, reason: null };
  if (meta.licenseGated && featureStoreConfig.storeSafeAllHidden) {
    return { state: FEATURE_STATE.HIDDEN, reason: 'store-safe' };
  }
  let state = rawState(key);
  let reason = null;
  const nextSeen = new Set(seen);
  nextSeen.add(key);
  (meta.requires || []).forEach((dep) => {
    if (nextSeen.has(dep)) return;
    const depState = effectiveStateInfo(dep, nextSeen).state;
    if (STATE_RANK[depState] < STATE_RANK[state]) {
      state = depState;
      reason = `dep:${dep}`;
    }
  });
  return { state, reason };
}
/** 有效状态 + 降级原因（后台展示用；reason 为 'store-safe' / 'dep:xxx' / null）。 */
export function featureStateInfo(key) {
  return effectiveStateInfo(key, new Set());
}
/** 唯一有效状态出口：original overrides → 上架兜底 → 依赖降级。 */
export function featureState(key) {
  return featureStateInfo(key).state;
}
export function isFeatureLive(key) {
  return featureState(key) === FEATURE_STATE.LIVE;
}
export function isFeatureLocked(key) {
  return featureState(key) === FEATURE_STATE.LOCKED;
}
export function isFeatureVisible(key) {
  return featureState(key) !== FEATURE_STATE.HIDDEN;
}
export function isFeatureHidden(key) {
  return featureState(key) === FEATURE_STATE.HIDDEN;
}
export function isLicenseGated(key) {
  return !!FEATURES[key]?.licenseGated;
}
/** 入口统一口径：hidden 不渲染；locked 落统一说明页；live 走真实路由。 */
export function featureEntry(key, liveHash) {
  const state = featureState(key);
  if (state === FEATURE_STATE.HIDDEN) return null;
  if (state === FEATURE_STATE.LOCKED) return { hash: `#coming-soon/${key}`, locked: true };
  return { hash: liveHash, locked: false };
}
// 按入口反查隐藏功能：调用方只传路径/菜单 key，不必知道它属于哪个功能。
// 只匹配有效 state === hidden——locked 功能仍保留入口（见 crypto）。
function hiddenFeatureBy(field, value) {
  const hit = Object.entries(FEATURES).find(([key, f]) =>
    featureState(key) === FEATURE_STATE.HIDDEN && Array.isArray(f[field]) && f[field].includes(value)
  );
  return hit ? hit[0] : null;
}
// 隐藏功能的深链落点：功能自己声明 redirectTo（多主体回「我的」），
// 未声明时沿用「资产」（委托账户等）。命中落点本身也属于另一个隐藏能力时继续解链，
// 避免一次重定向后又被下一跳收口（如 vatp 隐藏 → crypto-withdraw，而 crypto 也隐藏 → asset）。
export function hiddenRedirectForAppPath(path) {
  const first = hiddenFeatureBy('appPaths', path);
  if (!first) return null;
  const seen = new Set([path]);
  let to = FEATURES[first].redirectTo || 'asset';
  for (let i = 0; i < 10; i += 1) {
    if (seen.has(to)) return 'home';
    seen.add(to);
    const nextKey = hiddenFeatureBy('appPaths', to);
    if (!nextKey) break;
    to = FEATURES[nextKey].redirectTo || 'asset';
  }
  return to;
}
// 路由锁态统一口径：该路径归属的能力有效状态为 locked 时返回能力 key（router 渲染 ComingSoon）。
export function lockedFeatureForAppPath(path) {
  const hit = Object.entries(FEATURES).find(([key, f]) =>
    featureState(key) === FEATURE_STATE.LOCKED && Array.isArray(f.appPaths) && f.appPaths.includes(path)
  );
  return hit ? hit[0] : null;
}
export function hiddenFeatureForAdminMenu(menuKey) {
  return hiddenFeatureBy('adminMenus', menuKey);
}
export function hiddenFeatureForConfigTab(tabKey) {
  return hiddenFeatureBy('configTabs', tabKey);
}
