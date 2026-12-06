import { Lock } from 'lucide-react';
import { currentUser, getPiStatusForUser, PI_STATUS } from '../mock/data';
import { useLang } from '../i18n';

// PI 资格门（2026-12-02 · 首期落点：项目档案「分析」页签 + 资料申请）
//
// 定位：把「能不能看」从硬门改成分层——结构可见、资格内容锁定、状态可解释。
// 首期只做 gate 形态（整块状态卡），不做 blur：
//   首期锁的是键值表（核心财务 / 历史交易），一遮就是整表，模糊没有焦点只剩噪点；
//   模糊留给单个数字（基金净值 / 目标回报），待基金对外公布时再启用。
//
// 硬纪律：锁定态**不渲染 children**。竞品用 CSS blur 遮住真值，DOM 里数字原样存在——
//   读屏、innerText、截图 OCR、开发者工具都能拿到，等于锁了等于没锁。
//   这里 children 只是「守卫过了才挂载」的元素，锁定态根本不进 DOM。
//   注意：原型层数据仍在内存里；生产环境应由 API 按权限裁剪，不能只靠前端不渲染。
const GATE = {
  [PI_STATUS.NOT_SUBMITTED]: {
    hint: '完成专业投资者认证后可见',
    cta: '了解专业投资者服务',
    target: '#pi-services',
  },
  [PI_STATUS.PENDING_REVIEW]: {
    hint: '认证审核中 · 1–3 个工作日',
    cta: '查看进度',
    target: '#pi-submitted',
  },
  [PI_STATUS.REJECTED]: {
    hint: '认证未通过，可重新提交',
    cta: '重新认证',
    target: '#pi-services',
  },
  [PI_STATUS.EXPIRED]: {
    hint: '专业投资者资格已过期，请续期认证',
    cta: '续期认证',
    target: '#pi-services',
  },
};

/**
 * 资格门状态。返回的是词条 key（不在这里 t()），页面渲染时再翻译——
 * 否则语言切换时这段文案不跟着重渲染。
 */
export function usePiGate(forceLocked = false) {
  const pi = getPiStatusForUser(currentUser.id);
  const spec = GATE[pi] || GATE[PI_STATUS.NOT_SUBMITTED];
  // 游客态（2026-12-02）：未登录一律锁——currentUser 是模块单例（默认 u1，可能已认证），
  // 不强制锁定会把 u1 的 PI 资格当成游客的，直接放出财务与交易数据。
  if (forceLocked) {
    return {
      pi,
      locked: true,
      hintKey: '登录并完成专业投资者认证后查看',
      ctaKey: '了解专业投资者服务',
      target: '#pi-services',
    };
  }
  return {
    pi,
    locked: pi !== PI_STATUS.APPROVED,
    hintKey: spec.hint,
    ctaKey: spec.cta,
    target: spec.target,
  };
}

/**
 * 锁定包裹器：已认证直接渲染 children，未认证渲染整块状态卡。
 * children 在锁定态不会被挂载（见文件头「硬纪律」）。
 */
export default function PiLock({ children, navigate, locked = false }) {
  const { t } = useLang();
  const gate = usePiGate(locked);
  if (!gate.locked) return children;
  return (
    <div className="hb-lock" role="group" aria-label={t('该内容需完成专业投资者（PI）认证后查看')}>
      <div className="hb-lock-head">
        <Lock size={15} aria-hidden="true" />
        <span>{t(gate.hintKey)}</span>
      </div>
      <button type="button" className="hb-lock-cta" onClick={() => navigate(gate.target)}>
        {t(gate.ctaKey)}
      </button>
    </div>
  );
}

/**
 * 整页 PI 锁定态（2026-12-06）：用于「这一页整体属于 PI 层」的场景，
 * 例如项目路演详情（具体标的）与非 PI 用户直接访问的 PI 深链。
 * 与 block 版一样：锁定态不渲染任何业务内容，也不显示标题/产品名。
 */
export function PiPageLock({ navigate, isLoggedIn = false, title, body }) {
  const { t } = useLang();
  const gate = usePiGate(!isLoggedIn);
  const defaultTitle = gate.pi === PI_STATUS.EXPIRED
    ? '专业投资者资格已过期'
    : gate.pi === PI_STATUS.PENDING_REVIEW
      ? '专业投资者认证审核中'
      : '该内容仅向已确认的专业投资者提供';
  const defaultBody = gate.pi === PI_STATUS.EXPIRED
    ? '您的持仓、对账单与赎回不受影响；新认购与产品条款需续期后查看。'
    : gate.pi === PI_STATUS.PENDING_REVIEW
      ? '您的认证正在审核，通过后即可查看。持仓、对账单与赎回不受影响。'
      : '该内容涉及具体产品的条款、费率或认购安排。完成专业投资者认证后即可查看。';
  return (
    <div className="hb-lockpage">
      <span className="hb-lockpage-badge">{t('专业投资者专享')}</span>
      <h1>{t(title || defaultTitle)}</h1>
      <p>{t(body || defaultBody)}</p>
      <button type="button" className="hb-btn hb-btn--primary" onClick={() => navigate(gate.target)}>
        {t(gate.ctaKey)}
      </button>
    </div>
  );
}
