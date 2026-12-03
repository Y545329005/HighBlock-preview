import { Compass, Landmark, TrendingUp, UserRound, Wallet } from 'lucide-react';
import { useLang } from '../i18n';
import { getDiscoverSegment, isDiscoverPath } from '../shell/discover';

// 底部导航（2026-12-01 壳层重做）：探索 / 投资 / 我的。
// 变化：原「路演活动 / 项目市场」两个平级 Tab 合成「探索」（页内分段），
// 腾出的一级位置给「投资」（认购与账户），顺序才对应真实动作：先看 → 再谈账户。
//
// 2026-12-03：增加 variant=full 五格形态（探索 / 投资 / 基金 / 资产 / 我的）。
// 3 格是对外口径（基金、资产入口暂不对外公布），5 格用于内部演示与全功能走查——
// 基金域与资产域在 3 格壳里是孤岛，只靠深链可达；演示必须从底部导航走得到。
// 形态由 URL 决定：?variant=full / ?variant=compact，见 App.jsx 的 readNavVariant。
const TABS_COMPACT = [
  { key: 'discover', label: '探索', icon: Compass },
  { key: 'invest', label: '投资', icon: TrendingUp },
  { key: 'profile', label: '我的', icon: UserRound },
];

const TABS_FULL = [
  { key: 'discover', label: '探索', icon: Compass },
  { key: 'invest', label: '投资', icon: TrendingUp },
  { key: 'funds', label: '基金', icon: Landmark },
  { key: 'asset', label: '资产', icon: Wallet },
  { key: 'profile', label: '我的', icon: UserRound },
];

// 3 格形态下基金 / 资产没有独立 Tab：它们仍属于「投资」这一级，点亮投资位。
const COMPACT_ALIASES = {
  funds: 'invest',
  fund: 'invest',
  asset: 'invest',
  'asset-trend': 'invest',
  'fund-operation': 'invest',
  transactions: 'invest',
  'bank-cards': 'invest',
  'bank-card-add': 'invest',
};

export default function BottomNav({ current, onNavigate, variant = 'compact' }) {
  const { t } = useLang();
  const tabs = variant === 'full' ? TABS_FULL : TABS_COMPACT;

  const isOn = (key) => {
    if (key === 'discover') return isDiscoverPath(current);
    if (variant === 'compact') {
      return (COMPACT_ALIASES[current] || current) === key;
    }
    return current === key;
  };

  // 只有「真的就在这个 Tab 上」才回顶；别名点亮（compact 下 #funds 点亮投资）要真的跳回 #invest
  const isExact = (key) => (key === 'discover' ? isDiscoverPath(current) : current === key);

  const go = (key) => {
    // 复按当前 Tab 回顶（2026-12-02 反馈）：这是 iOS 原生与微信 / X / Instagram 的手势——
    // 点自己所在的那个 Tab，列表平滑滚回第一条。不用先滚到底才够得着「回到顶部」按钮。
    if (isExact(key)) {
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
    <nav className={`hb-nav${variant === 'full' ? ' hb-nav--full' : ''}`} aria-label={t('主导航')}>
      {tabs.map((tab) => {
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
