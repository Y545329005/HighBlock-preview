import { Compass, Home, TrendingUp, Wallet } from 'lucide-react';
import { useLang } from '../i18n';
import { getDiscoverSegment, isDiscoverPath } from '../shell/discover';

// 底部导航（2026-12-14 四格定版）：首页 / 探索 / 财富 / 资金。
//
// 首页（2026-12-14）：只回答「我的钱怎么样、下一步做什么」——资产卡 + 双格运营位
// （时间敏感 × 可行动）+ 待确权 + 快捷。它不承担内容流：档案/路演/研究仍在探索。
// 默认落点与登录后落点都是首页（见 App.jsx 的 HOME_TRACK 与 AuthPages.finishLogin）。
//
// 「我的」仍不占格：入口在探索页头左上角头像（DiscoverHeader），底层路由仍是二级页。
const TABS = [
  { key: 'home', label: '首页', icon: Home },
  { key: 'discover', label: '探索', icon: Compass },
  { key: 'invest', label: '财富', icon: TrendingUp },
  { key: 'asset', label: '资金', icon: Wallet },
];

export default function BottomNav({ current, onNavigate }) {
  const { t } = useLang();

  // 每格只点亮自己：探索的四个段落共用一格，其余按 hash 精确匹配。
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
