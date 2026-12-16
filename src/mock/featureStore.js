// 功能开关存储层（2026-12-16）
// 单独成文件：data.js（快照存取 / 审计）与 features.js（能力清单 / 有效状态推导）都读它，
// 避免 data.js 与 features.js 互相 import 形成循环。
// 生产环境这层由服务端配置接口替代（见 APP PRD §7.19.2 服务端配置契约）；原型用本地快照模拟。
export const featureOverrides = {};
export const featureStoreConfig = {
  // 上架合规兜底（2026-12-16）：一键把全部牌照类能力收成 hidden。
  // 缺省 false（兼容旧快照）；为 true 时覆盖所有 licenseGated 能力的单功能设置。
  storeSafeAllHidden: false,
};
