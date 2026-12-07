// 探索页认证进度条（2026-12-07）：登录后零引导问题的常驻触点。
//
// 位置：探索页标题区末尾（hb-disc-top 内、页签之前）——不吸顶、随标题滚走，
// 不影响 --hb-sticky-h（那个高度实测的是页签自身）。
//
// 状态→文案映射在 lib/accountStatus.js 的 authNudgeState（与「我的」/个人资料共用状态源）；
// 按「第一道未过的闸门」出一种，全过返回 null 不渲染。三个探索段共用本组件。
//
// 游客不渲染：认证属于账户功能，且此处不得触碰 currentUser 字段（公开页纪律）。
// 关闭后当天不再出现：localStorage 记当天日期键（比 sessionStorage 强——重开浏览器当天也不打扰），跨天自动恢复。
import { useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { useLang } from '../i18n';
import { currentUser } from '../mock/data';
import { authNudgeState } from '../lib/accountStatus';

const DISMISS_KEY = 'hbtc-authnudge-dismissed';

function todayStamp() {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export default function AuthNudge({ navigate, isLoggedIn = true }) {
  const { t } = useLang();
  // 关闭状态只在首帧读一次 localStorage（当天日期键）；当天内关闭后不再弹回。
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === todayStamp();
    } catch (e) {
      return false;
    }
  });
  if (!isLoggedIn || dismissed) return null;
  const s = authNudgeState(currentUser);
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
          setDismissed(true);
          try {
            localStorage.setItem(DISMISS_KEY, todayStamp());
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
