// 探索页头（2026-12-01 壳层）：当前服务 + 大标题 + 段切换，整体吸顶。
// 两个段（项目 / 路演）共用同一块头和同一组右上角动作，切换时页头高度不变——
// 高度不一致会让整页内容上下跳一下（项目段原来少了 40px 高的搜索按钮）。
//
// 右上角只放两件事：语言切换、消息。搜索入口撤掉（2026-12-01 反馈）。
// 页头不随滚动改样式：页签那条基线就是头的下沿。
//
// 2026-12-02 两处改：
// 1. 项目数从 eyebrow 搬到标题右侧——同一事实在页内已出现两次（精选 / 更多）。
//    统计位只表达一件事：这批档案有多少（附图件的「72 個過往項目」版式）。
// 2. 两段顺序换成 项目 / 路演：第一屏该展示平台唯一不可替代的资产（72 份投研档案），
//    路演只有个位数且大半已结束。
// 3. 把自身高度写进 --hb-sticky-h，供吸顶的筛选条定位（top = 页头下沿）。
//
// 2026-12-03：品牌行「HIGHBLOCK / DISCOVER」整行删除。这一格以后承载服务切换
// （Web3 钱包 / 数字资产入口从这里进），所以它显示的是「当前服务」，不再自我指涉品牌。

import { useEffect, useRef } from 'react';
import { Bell, MessageCircle } from 'lucide-react';
import { HbTabs } from '../ui/components';
import { useLang } from '../i18n';
import { setDiscoverSegment } from '../shell/discover';
import { currentUser, notifications } from '../mock/data';
import { ServiceChip } from './ServiceSwitch';

// 2026-12-02 标注：语言切换有专门入口（设定页），探索页头不再放第二个；
// 消息通知属于账户功能，游客态整枚隐藏。
function DiscoverActions({ navigate, isLoggedIn = true }) {
  const { t } = useLang();
  // 未读口径与「我的」页一致：只算当前用户可见的通知
  const unread = isLoggedIn
    ? notifications
      .filter((n) => !n.toUserId || n.toUserId === currentUser.id)
      .filter((n) => !n.read).length
    : 0;
  if (!isLoggedIn) {
    // 游客态（2026-12-02 标注）：右上换成「立即諮詢」胶囊。
    // 2026-12-02 改：直达留资页 #consult，不再绕登录——游客就是这页的目标人群，
    // 先要身份再给表单等于把线索挡在门外（登录态该位置仍是消息铃铛，两者互斥）。
    return (
      <div className="hb-disc-actions">
        <a className="hb-consult-pill" href="#consult">
          <MessageCircle size={15} strokeWidth={2} aria-hidden="true" />
          {t('立即咨询')}
        </a>
      </div>
    );
  }
  return (
    <div className="hb-disc-actions">
      <button
        type="button"
        className="hb-headbtn"
        onClick={() => navigate('#notifications')}
        aria-label={t('消息通知')}
      >
        <Bell size={18} strokeWidth={1.8} aria-hidden="true" />
        {unread > 0 ? <i className="hb-headbtn-dot" aria-hidden="true" /> : null}
      </button>
    </div>
  );
}

export default function DiscoverHeader({ navigate, current, count, right, isLoggedIn = true }) {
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
        <div className="hb-disc-head">
          <ServiceChip />
          {right || <DiscoverActions navigate={navigate} isLoggedIn={isLoggedIn} />}
        </div>

        <div className="hb-disc-title">
          <h1 className="hb-display" style={{ margin: '8px 0 12px' }}>{t('探索')}</h1>
          {count != null ? (
            <div className="hb-disc-stat">
              <b>{count}</b>
              <span>{t('个过往项目')}</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="hb-tabbar" ref={headRef}>
        <HbTabs
          fill
          ariaLabel={t('探索')}
          value={current}
          onChange={(key) => navigate(`#${key}`)}
          items={[
            // 页签文案与「路演」对齐用两个字：项目 / 路演
            { key: 'projects', label: t('项目档案') },
            { key: 'events', label: t('路演') },
          ]}
        />
      </div>
    </>
  );
}
