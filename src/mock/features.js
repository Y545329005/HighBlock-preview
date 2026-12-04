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
