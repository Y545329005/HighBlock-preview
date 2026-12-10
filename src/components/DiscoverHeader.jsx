// 探索页头（2026-12-01 壳层）：大标题 + 段切换，整体吸顶。
// 三个段（项目 / 路演 / 研究）共用同一块头和同一组右上角动作，切换时页头高度不变——
// 高度不一致会让整页内容上下跳一下（项目段原来少了 40px 高的搜索按钮）。
//
// 右上角动作：登录态是消息铃铛；游客是「立即咨询」胶囊；embed 由调用方传右侧动作。
// 左上角：「我的」头像（2026-12-04 四格底栏）。搜索入口撤掉（2026-12-01 反馈）。页头不随滚动改样式：页签那条基线就是头的下沿。
//
// 2026-12-02 两处改：
// 1. 项目数从 eyebrow 搬到标题右侧——同一事实在页内已出现两次（精选 / 更多）。
//    统计位只表达一件事：这批档案有多少（附图件的「72 個過往項目」版式）。
// 2. 两段顺序换成 项目 / 路演：第一屏该展示平台唯一不可替代的资产（72 份投研档案），
//    路演只有个位数且大半已结束。
// 3. 把自身高度写进 --hb-sticky-h，供吸顶的筛选条定位（top = 页头下沿）。
//
// 2026-12-04：服务切换整层撤除——数字资产是资产域里的托管账户，不是与「探索」平级的环境。
// 2026-12-06 按新标注放回「投资 / Web3」胶囊：它是两个模式的开关，不是服务目录；
//   托管根页同样渲染这枚胶囊（EnvSwitch），点「投资」回进入前那一页。
// 同日四格底栏：「我的」不再占底栏一格，左格改为头像入口（见下方说明）。
// 同日再调：「我的」头像改浅色小号（深蓝实心读成按钮/徽标），消息铃铛从「我的」页挪回这一行右端——
// 那行只有一枚图标时是「多出来的一行」，有两件事时才是真正的工具条。

import { useEffect, useRef } from 'react';
import { Bell, Headphones, MessageCircle, UserRound } from 'lucide-react';
import EnvSwitch from './EnvSwitch';
import AuthNudge from './AuthNudge';
import { HbTabs } from '../ui/components';
import { useLang } from '../i18n';
import { setDiscoverSegment } from '../shell/discover';
import { notifications, currentUser } from '../mock/data';
// 右上角动作（2026-12-04 再调整）：登录态的消息铃铛移到「我的」页右上角，
// 探索页不再保留动作行——标题与内容整体上移 32px。
// 游客态的「立即咨询」胶囊留在原位：它是游客唯一的转化入口，挪到「我的」等于把线索藏起来。
// embed 的返回键仍由调用方通过 right 传入，占同一行的右侧。
//
// 2026-12-04（四格底栏）：左格重新启用，但不再是服务切换——「我的」从底栏一格降为
// 探索页头左上角的头像按钮（Explore 是唯一入口页，探进来先看见账户）。
// embed 传 showMe={false}：嵌入壳自带「我的」Tab，页头只保留宿主返回键。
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
export default function DiscoverHeader({ navigate, current, count, countLabel, right, isLoggedIn = true, showMe = true }) {
  const { t } = useLang();
  const headRef = useRef(null);

  // 未读角标（2026-12-04 铃铛回到探索页头）：口径与「我的」页原实现一致——
  // 全员通知 + 发给当前用户、且未读。只有登录态才读 currentUser。
  const unread = isLoggedIn
    ? notifications.filter((n) => (!n.toUserId || n.toUserId === currentUser.id) && !n.read).length
    : 0;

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
        {/* 动作行恒定存在：左侧「我的」头像（2026-12-04 四格底栏后我的不再占格），
            右侧游客咨询胶囊 / embed 返回键。
            游客态同样渲染头像——游客版「我的」是登录/注册入口页，不是禁用态。 */}
        <div className="hb-disc-head">
          {/* 三栏：左头像 / 中环境胶囊 / 右消息或游客咨询。
              中栏必须是独立一格才真正居中——右侧游客胶囊比头像宽，space-between 会把胶囊推左。 */}
          <div className="hb-disc-side">
            {showMe ? (
              <button
                type="button"
                className="hb-headbtn hb-disc-me"
                onClick={() => navigate('#profile')}
                aria-label={t('我的')}
              >
                <UserRound size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            ) : null}
          </div>
          {/* 投资 / Web3 环境切换（2026-12-06）：与托管根页共用 EnvSwitch。
              Web3 指向数字资产托管账户；线上与本地一致可用（features.crypto = LIVE）。 */}
          <EnvSwitch
            active="invest"
            onInvest={() => navigate('#projects')}
            onWeb3={() => navigate('#crypto')}
            onWeb3Intent={() => { import('../pages/CryptoWallet'); }}
          />
          <div className="hb-disc-side hb-disc-side--end">
            {right || (!isLoggedIn ? <GuestConsult /> : null)}
            {/* 在线客服（2026-12-10）：与消息铃铛同排。客服页 #support 早已存在，
                但入口只在帮助中心与申购拦截处——首页找不到人问，是 P4 里最实的一条。 */}
            {showMe && isLoggedIn && !right ? (
              <button
                type="button"
                className="hb-headbtn hb-disc-support"
                onClick={() => navigate('#support')}
                aria-label={t('在线客服')}
              >
                <Headphones size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            ) : null}
            {/* 消息铃铛：游客态不渲染（通知属于账户功能）；embed 由宿主自带，showMe=false 时一并消失。 */}
            {showMe && isLoggedIn && !right ? (
              <button
                type="button"
                className="hb-headbtn hb-disc-bell"
                onClick={() => navigate('#notifications')}
                aria-label={t('消息通知')}
              >
                <Bell size={18} strokeWidth={1.8} aria-hidden="true" />
                {unread > 0 ? <i className="hb-headbtn-dot" aria-hidden="true" /> : null}
              </button>
            ) : null}
          </div>
        </div>

        <div className="hb-disc-title">
          <h1 className="hb-display">{t('探索')}</h1>
          {count != null ? (
            <div className="hb-disc-stat">
              <b>{count}</b>
              <span>{countLabel || t('个过往项目')}</span>
            </div>
          ) : null}
        </div>
        {/* 认证进度条（2026-12-07）：标题区末尾，不吸顶、随标题滚走；游客与全过用户不渲染。 */}
        <AuthNudge navigate={navigate} isLoggedIn={isLoggedIn} />
      </div>

      <div className="hb-tabbar" ref={headRef}>
        <HbTabs
          fill
          ariaLabel={t('探索')}
          value={current}
          onChange={(key) => navigate(`#${key}`)}
          items={[
            // 页签文案与「路演」对齐用两个字：项目 / 路演 / 研究
            { key: 'projects', label: t('项目档案') },
            { key: 'events', label: t('路演') },
            { key: 'insights', label: t('研究') },
            // 2026-12-10：基金产品属于「能投的」，从财富页移到探索第四段；财富只留持仓。
            // 游客不显示：基金产品只向已登录用户开放，未确认 PI 的登录用户进页面只看服务说明。
            ...(isLoggedIn ? [{ key: 'funds', label: t('基金') }] : []),
          ]}
        />
      </div>
    </>
  );
}
