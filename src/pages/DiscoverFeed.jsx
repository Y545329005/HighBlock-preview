// 探索：路演 + 项目（2026-12-10 第二轮 · 一条滚动，页签跟着走）
//
// 上一版把「过往项目」铺在路演段尾，等于把「项目」页签的内容抄了一遍，页签也永远停在「路演」。
// 现在 #events 与 #projects 是**同一份文档的两个落点**：
//   - 路演列表之后直接接项目段（搜索 / 赛道筛选 / 72 张卡，就是项目档案页本体，不是副本）；
//   - 滚进项目段时页签自动切到「项目」，往回滚又切回「路演」——页面没有换、没有重排，
//     所以不存在「跳一下」；地址用 replace 跟随（不压导航栈）；
//   - 点页签：页签已吸顶就停在页签下沿（不回页面顶部），在顶部时留在顶部；
//   - 进详情再返回还原原来的滚动位置（shell/scroll.js，10 分钟内有效）。
//
// 页头只渲染一次：标题区随内容滚走，页签吸顶；计数（7 场路演 / 72 个过往项目）跟当前段走。
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { getLiveEvents, getLiveProjects } from '../mock/data';
import { useLang } from '../i18n';
import DiscoverHeader from '../components/DiscoverHeader';
import EventsFeed from '../components/EventsFeed';
import ProjectsFeed from '../components/ProjectsFeed';
import { rememberScroll, readScroll } from '../shell/scroll';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

export default function DiscoverFeed({
  focus = 'events',
  navigate,
  replaceNavigate,
  goBack,
  setToast,
  isLoggedIn = true,
  embed = false,
}) {
  const { t } = useLang();
  const [seg, setSeg] = useState(focus === 'projects' ? 'projects' : 'events');
  const focusRef = useRef(seg);
  const seamRef = useRef(null);
  const rafRef = useRef(0);
  // 页签的自然位置与高度：`.hb-disc-top` 没有吸顶行为，offsetHeight 恒等于页签的绝对顶端
  // （`.hb-tabbar` 紧跟在它后面、`.hb-page` 顶部无内边距）。吸顶后 rect 会失真，所以只量 offset。
  const tabsTopRef = useRef(0);
  const tabsHRef = useRef(49);

  const measureTabs = () => {
    const top = document.querySelector('.hb-disc-top');
    const tabs = document.querySelector('.hb-tabbar');
    if (top) tabsTopRef.current = Math.round(top.offsetHeight);
    if (tabs) tabsHRef.current = Math.round(tabs.offsetHeight);
  };

  // 段分界：路演段与项目段之间那枚 0 高的哨兵，rect 不受吸顶影响，随时可读
  const seamTop = () => (seamRef.current ? seamRef.current.getBoundingClientRect().top + window.scrollY : Infinity);

  useLayoutEffect(() => {
    // 布局阶段先归零再量：此刻页签一定在原位，量完立即定位，浏览器还没绘制，看不到跳动
    window.scrollTo(0, 0);
    measureTabs();
    const restored = readScroll(focus);
    if (restored != null) {
      window.scrollTo(0, restored);
    } else if (focus === 'projects') {
      window.scrollTo(0, Math.max(0, Math.round(seamTop() - tabsHRef.current)));
    }
    setSeg(focus === 'projects' ? 'projects' : 'events');
    // 只跑一次：之后段的变化由滚动与点按驱动，focus 跟随 hash 只用于初始落点
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 页头高度会随语言 / 认证进度条变化：跟着重量，别让分界线错位
  useEffect(() => {
    const top = document.querySelector('.hb-disc-top');
    if (!top || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => measureTabs());
    ro.observe(top);
    return () => ro.disconnect();
  }, []);

  // 滚动时算当前段（rAF 节流，只在跨界时改一次 state）
  useEffect(() => {
    const onScroll = () => {
      if (rafRef.current) return;
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0;
        if (!seamRef.current) return;
        const boundary = seamTop() - tabsHRef.current;
        const y = window.scrollY;
        const next = y + 2 >= boundary ? 'projects' : 'events';
        // 滚动时就记位置：卸载时读 y 已经晚了（路由提交先换 DOM，浏览器把 scrollY 夹到 0）
        rememberScroll(next, y);
        setSeg((cur) => (cur === next ? cur : next));
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 段变了就同步地址（replace，不压栈、不产生返回条目）
  useEffect(() => {
    focusRef.current = focus;
    if (focus === seg) return;
    if (replaceNavigate) replaceNavigate(`#${seg}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seg, focus]);

  const goSeg = (key) => {
    if (key === 'events') {
      // 页签已吸顶：停在页签下沿，不把「探索」大标题重新翻出来；在顶部时本就该留在顶部
      const pinned = window.scrollY >= tabsTopRef.current - 2;
      window.scrollTo(0, pinned ? tabsTopRef.current : 0);
    } else {
      window.scrollTo(0, Math.max(0, Math.round(seamTop() - tabsHRef.current)));
    }
    setSeg(key);
    if (focusRef.current !== key && replaceNavigate) replaceNavigate(`#${key}`);
  };

  const onTab = (key) => {
    if (key === 'events' || key === 'projects') {
      goSeg(key);
      return;
    }
    navigate(`#${key}`);
  };

  const isProjects = seg === 'projects';

  return (
    <div className="hb-app">
      <div className="hb-page">
        <DiscoverHeader
          navigate={navigate}
          current={seg}
          onChange={onTab}
          count={isProjects ? getLiveProjects().length : getLiveEvents().length}
          countLabel={isProjects ? t('个过往项目') : t('场路演')}
          right={
            embed ? (
              <button className="hb-btn hb-btn--text" onClick={() => goBack('#wealth')} aria-label={t('返回')}>
                <ArrowLeft size={18} />
              </button>
            ) : undefined
          }
          isLoggedIn={isLoggedIn}
          showMe={!embed}
        />

        <div className="hb-body">
          <div className="hb-feed-events">
            <EventsFeed navigate={navigate} isLoggedIn={isLoggedIn} />
          </div>
          {/* 分界哨兵：滚到这里就是「项目」段（0 高，不占版面；上距把两段拉开） */}
          <div className="hb-feed-seam" ref={seamRef} aria-hidden="true" />
          <ProjectsFeed navigate={navigate} setToast={setToast} isLoggedIn={isLoggedIn} />
        </div>
      </div>
    </div>
  );
}
