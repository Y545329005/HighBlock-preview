import { Compass, Landmark, TrendingUp, Wallet } from 'lucide-react';
import { useLang } from '../i18n';
import { getDiscoverSegment, isDiscoverPath } from '../shell/discover';

// 底部导航（2026-12-04 四格定版）：探索 / 投资 / 基金 / 资产。
//
// 变化：原三格（探索 / 投资 / 我的）里的基金、资产只靠「我的」两行入口，资产内容最多却埋得最深；
// 本轮把资产提为一级页，基金同批上格——四个格子对应四条用户目标：看 / 投 / 选产品 / 管钱。
// 「我的」不再占格：入口移到探索页头左上角头像（DiscoverHeader），底层路由仍是顶层页。
//
// 双形态（?variant=full 五格）同日退役：它存在的唯一理由是「3 格壳里基金/资产只能深链」，
// 两者都上格之后 5 格与 4 格的差异只剩一个「我的」，反而多一套形态要维护。
// 旧 localStorage 键 hbtc-nav-variant 不再读取，残留值无害。
const TABS = [
  { key: 'discover', label: '探索', icon: Compass },
  { key: 'invest', label: '投资', icon: TrendingUp },
  { key: 'funds', label: '基金', icon: Landmark },
  { key: 'asset', label: '资产', icon: Wallet },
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
