import { Compass, TrendingUp, UserRound } from 'lucide-react';
import { useLang } from '../i18n';
import { getDiscoverSegment, isDiscoverPath } from '../shell/discover';

// 底部导航（2026-12-01 壳层重做）：探索 / 投资 / 我的。
// 变化：原「路演活动 / 项目市场」两个平级 Tab 合成「探索」（页内分段），
// 腾出的一级位置给「投资」（认购与账户），顺序才对应真实动作：先看 → 再谈账户。
// 样式走新基座（.hb-nav 自带 token），未迁移页面下方也会跟着换——导航是全局壳，
// 只有 3 个图标位，不存在「半新半旧」的观感问题。
const TABS = [
  { key: 'discover', label: '探索', icon: Compass },
  { key: 'invest', label: '投资', icon: TrendingUp },
  { key: 'profile', label: '我的', icon: UserRound },
];

export default function BottomNav({ current, onNavigate }) {
  const { t } = useLang();

  const isOn = (key) => {
    if (key === 'discover') return isDiscoverPath(current);
    return current === key;
  };

  const go = (key) => {
    // 复按当前 Tab 回顶（2026-12-02 反馈）：这是 iOS 原生与微信 / X / Instagram 的手势——
    // 点自己所在的那个 Tab，列表平滑滚回第一条。不用先滚到底才够得着「回到顶部」按钮。
    if (isOn(key)) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (key === 'discover') {
      onNavigate(`#${getDiscoverSegment()}`);
      return;
    }
    onNavigate(`#${key}`);
  };

  return (
    <nav className="hb-nav" aria-label={t('主导航')}>
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const on = isOn(tab.key);
        return (
          <button
            key={tab.key}
            type="button"
            className={`hb-navitem${on ? ' is-on' : ''}`}
            aria-current={on ? 'page' : undefined}
            onClick={() => go(tab.key)}
          >
            <Icon aria-hidden="true" />
            <span>{t(tab.label)}</span>
          </button>
        );
      })}
    </nav>
  );
}
