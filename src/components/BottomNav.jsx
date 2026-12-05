import { Compass, TrendingUp, Wallet } from 'lucide-react';
import { useLang } from '../i18n';
import { getDiscoverSegment, isDiscoverPath } from '../shell/discover';

// 底部导航（2026-12-05 三格定版，第三轮）：探索 / 财富 / 资金。
//
// 基金撤出底栏：下一阶段是「代售其他平台的基金」，用户的行为是「有钱要配置」，
// 不是每天看货架。落点收进财富页「基金持仓」段头（基金产品 ›），资金页服务里另有入口，列表页 #funds
// 降为二级页，详情/申购/赎回/结单的返回链不变。
// 「我的」仍不占格：入口在探索页头左上角头像（DiscoverHeader），底层路由仍是二级页。
const TABS = [
  { key: 'discover', label: '探索', icon: Compass },
  { key: 'invest', label: '财富', icon: TrendingUp },
  { key: 'asset', label: '资金', icon: Wallet },
];

export default function BottomNav({ current, onNavigate }) {
  const { t } = useLang();

  // 每格只点亮自己：基金 / 资产已有独立格子，不再借「投资」位（旧 COMPACT_ALIASES 随双形态一并删除）。
  const isOn = (key) => (key === 'discover' ? isDiscoverPath(current) : current === key);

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
