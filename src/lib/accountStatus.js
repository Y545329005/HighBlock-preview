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
