// 账户资格状态（2026-12-04 晚）：我的页与「个人资料」页共用同一套映射。
//
// 为什么单独一个模块：这两个页面一个显示状态摘要、一个显示明细，映射若各写一份，
// 改一处忘一处就会出现「我的说已认证、个人资料说审核中」。状态词与 tone 的取值
// 与门控同源（getPiStatusForUser 含过期派生）。
import { KYC_STATUS, PI_STATUS, getPiStatusForUser } from '../mock/data';

const KYC_META = {
  [KYC_STATUS.APPROVED]: { label: '已认证', tone: 'ok', target: null },
  [KYC_STATUS.PENDING_REVIEW]: { label: '审核中', tone: 'gold', target: '#kyc-submitted' },
  [KYC_STATUS.REQUIRES_ACTION]: { label: '待补件', tone: 'warn', target: '#kyc-submitted' },
  [KYC_STATUS.REJECTED]: { label: '未通过', tone: 'warn', target: '#kyc-submitted' },
  [KYC_STATUS.EXPIRED]: { label: '已过期', tone: 'warn', target: '#support' },
  [KYC_STATUS.NOT_STARTED]: { label: '未认证', tone: 'muted', target: '#kyc-start' },
  [KYC_STATUS.IN_PROGRESS]: { label: '未认证', tone: 'muted', target: '#kyc-start' },
};

const PI_META = {
  verified: { label: '已认证', tone: 'ok', target: null },
  pending: { label: '审核中', tone: 'gold', target: '#pi-submitted' },
  rejected: { label: '未通过', tone: 'warn', target: '#kyc-pi' },
  expired: { label: '已过期', tone: 'warn', target: '#kyc-pi' },
  none: { label: '未认证', tone: 'muted', target: '#kyc-pi' },
};

const PI_STATE = {
  [PI_STATUS.APPROVED]: 'verified',
  [PI_STATUS.EXPIRED]: 'expired',
  [PI_STATUS.PENDING_REVIEW]: 'pending',
  [PI_STATUS.REJECTED]: 'rejected',
};

export function kycMetaOf(user) {
  return KYC_META[user.kyc_status] || KYC_META[KYC_STATUS.NOT_STARTED];
}

export function piStateOf(user) {
  return PI_STATE[getPiStatusForUser(user.id)] || 'none';
}

export function piMetaOf(user) {
  return PI_META[piStateOf(user)] || PI_META.none;
}

// 有效期只在 verified 时展示——过期 / 审核中时摆一行日期会与状态行自相矛盾。
export function piExpiryOf(user, state) {
  return state === 'verified' ? user.pi?.expiresAt : undefined;
}

// 认证进度条（2026-12-07）：探索页常驻触点与财富页资格空态共用同一份「第一道未过的闸门」映射。
// 探索页登录后零引导的收口：不管从哪里登录、认证中途退出到哪，回到探索都有进度触点。
// 全过返回 null（不渲染）。文案 key 是简体原文，渲染走 t()；target 与上方 META 同源口径。
export function authNudgeState(user) {
  const kyc = user?.kyc_status;
  const pi = getPiStatusForUser(user?.id);
  if (kyc === KYC_STATUS.APPROVED) {
    if (pi === PI_STATUS.APPROVED) return null;
    if (pi === PI_STATUS.PENDING_REVIEW) {
      return { main: '专业投资者认证审核中', sub: '审核通过后即会通知您', cta: '查看进度', target: '#pi-submitted' };
    }
    return { main: '完成专业投资者认证', sub: '认证后可查看基金产品与认购', cta: '去认证', target: '#kyc-pi' };
  }
  if (kyc === KYC_STATUS.PENDING_REVIEW) {
    return { main: '实名认证审核中', sub: '通过后即可认购与配置基金', cta: '查看进度', target: '#kyc-submitted' };
  }
  if (kyc === KYC_STATUS.REQUIRES_ACTION) {
    return { main: '实名认证材料需补充', sub: '补齐材料后即可继续', cta: '查看详情', target: '#kyc-submitted' };
  }
  if (kyc === KYC_STATUS.REJECTED) {
    return { main: '实名认证未通过', sub: '修正资料后可重新提交', cta: '重新提交', target: '#kyc-start' };
  }
  if (kyc === KYC_STATUS.EXPIRED) {
    return { main: '实名认证已过期', sub: '请联系客户经理重新安排', cta: '联系客服', target: '#support' };
  }
  return { main: '完成实名认证后即可认购', sub: '认证期间仍可浏览全部研究', cta: '去认证', target: '#kyc-start' };
}
