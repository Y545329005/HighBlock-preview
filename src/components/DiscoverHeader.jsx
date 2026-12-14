// 探索页头（2026-12-01 壳层）：大标题 + 数量 + 四段页签，页签吸顶。
// 四段（路演 / 项目 / 研究 / 基金）共用同一块头；页签高度写进 --hb-sticky-h，
// 供吸顶的筛选条定位（top = 页头下沿）。
//
// 2026-12-15 页头迁移：头像（我的）/ 投资·Web3 环境胶囊 / 在线客服 / 认证引导条
// 属全局壳层，已迁至首页（Home.jsx）。探索页头只留内容身份：标题、数量、四段页签。
// 例外：游客的「立即咨询」胶囊留在探索（内容页的唯一主动转化入口）；
// embed 由调用方传右侧动作（宿主返回键），占同一行右侧。

import { useEffect, useRef } from 'react';
import { MessageCircle } from 'lucide-react';
import { HbTabs } from '../ui/components';
import { useLang } from '../i18n';
import { setDiscoverSegment } from '../shell/discover';
function GuestConsult() {
  const { t } = useLang();
  // 游客（2026-12-02）：直达留资页 #consult，不再绕登录。
  return (
    <div className="hb-disc-actions">
      <a className="hb-consult-pill" href="#consult">
        <MessageCircle size={15} strokeWidth={2} aria-hidden="true" />
        {t('立即咨询')}
      </a>
    </div>
  );
}
export default function DiscoverHeader({ navigate, current, onChange, count, countLabel, right, isLoggedIn = true }) {
  const { t } = useLang();
  const headRef = useRef(null);

  // 进入某一段即记为「上次停留」
  useEffect(() => {
    setDiscoverSegment(current);
  }, [current]);

  // 吸顶筛选条要知道页头下沿在哪：页头高度随语言/字体变，不能写死 156px
  useEffect(() => {
    const el = headRef.current;
    if (!el) return undefined;
    const apply = () => {
      document.documentElement.style.setProperty('--hb-sticky-h', `${Math.round(el.getBoundingClientRect().height)}px`);
    };
    apply();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <>
      {/* 标题区随内容滚走，只有页签吸顶（2026-12-02 反馈）：
          浏览列表时「探索 + 72 個過往項目」不再提供任何信息，却长期占掉 100px。
          页签吸顶后，筛选条再吸在它下沿（-s 见 --hb-sticky-h）。 */}
      <div className="hb-disc-top">
        {/* 2026-12-15 页头迁移：头像 / 投资·Web3 / 在线客服 / 认证引导条 属全局壳层，
            已迁至首页；这里只保留内容头（标题 + 数量 + 四段页签）。
            embed 的宿主返回键（right）与游客的「立即咨询」胶囊仍留在此行。 */}
        {right || !isLoggedIn ? (
          <div className="hb-disc-head hb-disc-head--end">
            <div className="hb-disc-side hb-disc-side--end">
              {right || <GuestConsult />}
            </div>
          </div>
        ) : null}

        <div className="hb-disc-title">
          <h1 className="hb-display">{t('探索')}</h1>
          {count != null ? (
            <div className="hb-disc-stat">
              <b>{count}</b>
              <span>{countLabel || t('个过往项目')}</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="hb-tabbar" ref={headRef}>
        <HbTabs
          fill
          ariaLabel={t('探索')}
          value={current}
          // 2026-12-10：路演与项目是同一条滚动的两段，切它们只滚动、不换页（DiscoverFeed 的 onTab）；
          // 研究 / 基金仍是独立页面，照旧导航。不传 onChange 的页面行为不变。
          onChange={(key) => (onChange ? onChange(key) : navigate(`#${key}`))}
          items={[
            // 页签文案与「路演」对齐用两个字：路演 / 项目 / 研究（2026-12-10 路演排第一）
            { key: 'events', label: t('路演') },
            { key: 'projects', label: t('项目档案') },
            { key: 'insights', label: t('研究') },
            // 2026-12-14：四段对所有人一致（游客也看到「基金」）。段内对非 PI 只有服务说明，
            // 不含产品名/净值/费率；「页签存在就必须滚到段」比「按身份少一枚」更重要——
            // 同一排页签里一半滚一半换页，正是本轮要修的问题。
            { key: 'funds', label: t('基金') },
          ]}
        />
      </div>
    </>
  );
}
