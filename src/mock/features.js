// 功能开关（2026-12-03 · 先建后锁）
//
// 状态：
//   live   —— 可用，入口与动作都正常；
//   locked —— 可见但不可用：入口保留，点进去统一落「敬请期待」锁态；
//   hidden —— 不展示（连入口都没有）。
//
// 纪律：一处定义，入口、路由、详情都读这里。页面里不要再写死布尔，
// 否则同一功能会在「入口 / 详情 / 后台」三处出现不同状态。
// 依据：docs/decisions/会议纪要-2026-12-03.md 第五节 P2。
export const FEATURE_STATE = {
  LIVE: 'live',
  LOCKED: 'locked',
  HIDDEN: 'hidden',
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
  // 数字资产：VA 服务尚未开闸。先保留入口与锁态，避免「界面在卖、牌照没到」。
  crypto: {
    state: FEATURE_STATE.LOCKED,
    title: '数字资产',
    note: '数字资产托管服务即将开放，敬请期待。',
  },
  // 换汇：当前基金只收 HKD，没有 USD/CNH 的申购路径；11-02 口径暂停。
  // 入口保留为锁态，避免「功能消失」；后台三条断点补齐后可开闸。
  fx: {
    state: FEATURE_STATE.LOCKED,
    title: '换汇',
    note: '换汇服务即将开放，敬请期待。',
  },
  // 邀请：注册页只有「推荐人」归因字段，没有独立的邀请页与奖励。
  invite: {
    state: FEATURE_STATE.LOCKED,
    title: '邀请好友',
    note: '邀请功能即将开放，敬请期待。',
  },
  // 路演回放：项目详情里的「回放」因空壳被撤，等有内容再开。
  replay: {
    state: FEATURE_STATE.LOCKED,
    title: '路演回放',
    note: '路演回放即将开放，敬请期待。',
  },
  // 全景财富（2026-12-05 下线）：外部自报资产要客户把房产、保险、外部存款告诉平台，
  // 人性上无人愿意维护；没有外部数据源，「全景」就只剩平台资产——与资产页、组合诊断重复。
  // 整页隐藏，流动性阶梯并入资产页；数据层 externalAssets 保留，接真实外部账户时再开。
  wealth: {
    state: FEATURE_STATE.HIDDEN,
    title: '全景财富',
    note: '',
    appPaths: ['wealth-overview'],
  },
  // 质押额度（2026-12-05 锁态）：形态属 SFC 第 8 类「证券保证金融资」，
  // 1/4/9 类不含。页面与数据保留，等牌照或持牌合作方确定后再开。
  pledge: {
    state: FEATURE_STATE.LOCKED,
    title: '质押额度',
    note: '融资服务即将开放，敬请期待。',
  },
};

export function featureState(key) {
  return FEATURES[key]?.state || FEATURE_STATE.HIDDEN;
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

// 按入口反查隐藏功能：调用方只传路径/菜单 key，不必知道它属于哪个功能。
// 只匹配 state === hidden——locked 功能仍保留入口（见 crypto）。
function hiddenFeatureBy(field, value) {
  const hit = Object.entries(FEATURES).find(([, f]) =>
    f.state === FEATURE_STATE.HIDDEN && Array.isArray(f[field]) && f[field].includes(value)
  );
  return hit ? hit[0] : null;
}

export function hiddenFeatureForAppPath(path) {
  return hiddenFeatureBy('appPaths', path);
}

export function hiddenFeatureForAdminMenu(menuKey) {
  return hiddenFeatureBy('adminMenus', menuKey);
}

export function hiddenFeatureForConfigTab(tabKey) {
  return hiddenFeatureBy('configTabs', tabKey);
}
