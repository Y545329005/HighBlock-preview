// 内容分级（2026-12-06 · RO「PI material」口径）
//
// 分级轴不是「内容多少」，而是「是否构成具体产品 / 集資計劃的要约或招揽」：
//   public  —— 纯市场、行业、公司研究，不指向任何可认购安排；
//   account —— 用户自己的钱与记录（持仓、订单、单据、通知、设置）；
//   pi      —— 具体产品的条款、费率、额度、认购动作，只向已确认的专业投资者展示；
//   internal—— 未持牌 / 未上线 / 后台。
//
// 本文件是「哪条路由属于哪一层」的唯一事实源。页面内区块（项目交易层、基金产品）
// 由 ContentGate / PiLock 判定，不在这里按页面写死。
//
// 硬纪律：PI 层不满足时不得渲染真值，也不得把内容预置进 API 响应。
// 生产环境应在接口层按身份裁剪；前端不挂载只是第二道。

import { getPiStatusForUser, PI_STATUS, isPiEvent } from '../mock/data';

export { isPiEvent };

export const TIER = {
  PUBLIC: 'public',
  ACCOUNT: 'account',
  KYC: 'kyc',
  PI: 'pi',
  INTERNAL: 'internal',
};

// 游客也能读的页面。判据：内容全部是公开研究、公开活动信息或入口页。
export const PUBLIC_ROUTES = new Set([
  'projects', 'project',
  'events', 'event',
  'insights', 'insight', 'sector',
  'about', 'consult', 'pi-services',
  'profile', 'invest', 'settings',
  'privacy-list',
  // 设计基座评审页：不进导航，仅深链可达（开发/评审用）
  'ui-kit',
]);

// 整页属于 PI 层的路由。命中且 PI 未确认时，路由层统一落 #pi-services。
// 注意：funds（基金首页）不在此列——它同时承载「持仓 / 对账单 / 赎回」服务面，
// 过期 PI 仍要能进去；页面内部再按 piOk 决定产品页签是否出现。
export const PI_ROUTES = new Set([
  'fund', 'fund-subscribe',
  'compare',
  'fee-calculator',
]);

export function tierOfRoute(path) {
  if (PUBLIC_ROUTES.has(path)) return TIER.PUBLIC;
  if (PI_ROUTES.has(path)) return TIER.PI;
  return TIER.ACCOUNT;
}

export function isPiApproved(userId) {
  return Boolean(userId) && getPiStatusForUser(userId) === PI_STATUS.APPROVED;
}

// 项目是否带交易层：有 offering，或 dossier 里明确写了 deal（Pre-IPO / 权益转让）。
// 用于后台/页面展示分级理由，不用于路由门控。
export function projectHasTransaction(project, offering) {
  return Boolean(offering) || Boolean(project?.dossier?.deal);
}

export default { TIER, PUBLIC_ROUTES, PI_ROUTES, tierOfRoute, isPiApproved, isPiEvent, projectHasTransaction };
