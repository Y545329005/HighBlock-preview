// 探索页认证进度条（2026-12-07）：登录后零引导问题的常驻触点。
// 游客态（2026-12-08）：同位置同构渲染登录引导条——此前游客此行整行消失，
// 登录用户有进度承接、游客没有，结构不对称；游客的登录触点全是动作触发式
// （点卡/点格才撞登录墙），第一屏没有主动提示。
//
// 位置：探索页标题区末尾（hb-disc-top 内、页签之前）——不吸顶、随标题滚走，
// 不影响 --hb-sticky-h（那个高度实测的是页签自身）。
//
// 状态→文案映射在 lib/accountStatus.js 的 authNudgeState（与「我的」/个人资料共用状态源）；
// 按「第一道未过的闸门」出一种，全过返回 null 不渲染。三个探索段共用本组件。
//
// 游客分支不触碰 currentUser 任何字段（公开页纪律）：文案用组件内常量 GUEST_STATE，
// 三元短路保证只有登录态才调 authNudgeState(currentUser)。
// 两种身份的关闭互不干扰：各记各的 localStorage 当天日期键（游客关掉登录条 ≠
// 登录后不想看认证条）；dismissedAt 记关闭时的 key 名——组件生命周期内登录态
// 切换（游客登录不刷新）时，新身份的 key 不等 → 自动恢复显示。
import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { useLang } from '../i18n';
import { currentUser } from '../mock/data';
import { authNudgeState } from '../lib/accountStatus';

const DISMISS_KEY = 'hbtc-authnudge-dismissed';
const GUEST_DISMISS_KEY = 'hbtc-authnudge-guest-dismissed';

// 游客引导文案（2026-12-08 拍板「功能向」）：只写登录后真实存在的能力
// （关注 / 对比 / 认证进度），不写「开启专属内容」——研究已对游客全量公开，
// 那句不成立。变量型 t() 是 check:copy 盲区，词条手工进 en/zhHK 词典。
const GUEST_STATE = {
  main: '登录后可关注项目与跟进认证',
  sub: '关注、对比与认证进度需登录使用',
  cta: '登录',
  target: `#login?from=${encodeURIComponent('#projects')}`,
};

function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export default function AuthNudge({ navigate, isLoggedIn = true }) {
  const { t } = useLang();
  // 关闭状态只在首帧读一次 localStorage（当天日期键）；存 key 名而不是布尔。
  const [dismissedAt, setDismissedAt] = useState(() => {
    try {
      const k = isLoggedIn ? DISMISS_KEY : GUEST_DISMISS_KEY;
      return localStorage.getItem(k) === todayStamp() ? k : null;
    } catch (e) {
      return null;
    }
  });
  const dismissKey = isLoggedIn ? DISMISS_KEY : GUEST_DISMISS_KEY;
  if (dismissedAt === dismissKey) return null;
  const s = isLoggedIn ? authNudgeState(currentUser) : GUEST_STATE;
  if (!s) return null;
  return (
    <div className="hb-authnudge">
      <div className="hb-authnudge-tx">
        <b>{t(s.main)}</b>
        <span>{t(s.sub)}</span>
      </div>
      <button
        type="button"
        className="hb-authnudge-cta"
        onClick={() => navigate(s.target)}
      >
        {t(s.cta)}
        <ChevronRight size={13} strokeWidth={2.2} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="hb-authnudge-x"
        aria-label={t('关闭')}
        onClick={() => {
          setDismissedAt(dismissKey);
          try {
            localStorage.setItem(dismissKey, todayStamp());
          } catch (e) {
            /* 隐私模式：仅本次会话内隐藏 */
          }
        }}
      >
        <X size={14} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}
