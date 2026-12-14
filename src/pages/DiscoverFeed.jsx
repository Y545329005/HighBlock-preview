// 探索：路演 / 项目 / 研究 / 基金（2026-12-14 · 四段一条滚动）
//
// 12-10 只把「路演 + 项目」合成一条滚动，另外两段仍换页——同一排页签出现两种结果。
// 现在四段都是同一份文档的一段，页签只做两件事：高亮当前段、滚到某一段。
//   - 页签一律「滚到段」，不再有「有的滚、有的换页」；
//   - 滚到哪段、页签亮哪段；地址用 replace 跟随（不压栈、不产生返回条目）；
//   - 点页签：页签已吸顶就停在页签下沿，在顶部时留在顶部；
//   - 进详情再返回还原原来的滚动位置（shell/scroll.js，10 分钟内有效）。
//
// 两个必须记住的约束：
// 1. 段高会变（项目段有吸顶搜索与赛道筛选）。筛选一变就把人送回项目段顶——
//    否则文档缩短时浏览器会把滚动夹到新底部，人会被甩进后面的段。
// 2. `.hb-searchwrap` 的吸顶范围必须锁在项目段内（容器是这段的 div），
//    否则搜索条会一路跟到研究、基金段。
//
// 基金段按身份两种内容：PI 已确认 = 产品卡；其他 = 服务说明（无产品名/净值/费率）。
// 计数只在能看内容时出现——不向非 PI 透露产品数量。
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  getLiveEvents, getLiveProjects, funds, getPiStatusForUser, PI_STATUS, currentUser,
} from '../mock/data';
import { INSIGHTS } from '../mock/insights';
import { useLang } from '../i18n';
import DiscoverHeader from '../components/DiscoverHeader';
import EventsFeed from '../components/EventsFeed';
import ProjectsFeed from '../components/ProjectsFeed';
import InsightsFeed from '../components/InsightsFeed';
import FundsShelf from '../components/FundsShelf';
import { rememberScroll, readScroll } from '../shell/scroll';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

const SEGS = ['events', 'projects', 'insights', 'funds'];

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
  const [seg, setSeg] = useState(SEGS.includes(focus) ? focus : 'events');
  const focusRef = useRef(seg);
  const segEls = useRef({});
  const rafRef = useRef(0);
  // 页签的自然位置与高度：`.hb-disc-top` 没有吸顶行为，offsetHeight 恒等于页签的绝对顶端
  // （`.hb-tabbar` 紧跟在它后面、`.hb-page` 顶部无内边距）。吸顶后 rect 会失真，所以只量 offset。
  const tabsTopRef = useRef(0);
  const tabsHRef = useRef(49);

  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;

  const measureTabs = () => {
    const top = document.querySelector('.hb-disc-top');
    const tabs = document.querySelector('.hb-tabbar');
    if (top) tabsTopRef.current = Math.round(top.offsetHeight);
    if (tabs) tabsHRef.current = Math.round(tabs.offsetHeight);
  };

  // 段顶：段容器本身不吸顶，rect 随时可读（吸顶的是它里面的搜索条）
  const segTop = (key) => {
    const el = segEls.current[key];
    return el ? el.getBoundingClientRect().top + window.scrollY : Infinity;
  };
  const segLanding = (key) => (key === 'events'
    ? (window.scrollY >= tabsTopRef.current - 2 ? Math.round(tabsTopRef.current) : 0)
    : Math.max(0, Math.round(segTop(key) - tabsHRef.current)));

  useLayoutEffect(() => {
    // 布局阶段先归零再量：此刻页签一定在原位，量完立即定位，浏览器还没绘制，看不到跳动
    window.scrollTo(0, 0);
    measureTabs();
    const restored = readScroll(focus);
    if (restored != null) {
      window.scrollTo(0, restored);
    } else if (focus !== 'events') {
      window.scrollTo(0, Math.max(0, Math.round(segTop(focus) - tabsHRef.current)));
    }
    setSeg(SEGS.includes(focus) ? focus : 'events');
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
        const y = window.scrollY;
        const limit = y + tabsHRef.current + 2;
        let next = SEGS[0];
        for (const key of SEGS) {
          if (segTop(key) <= limit) next = key;
        }
        // 最后一段可能短于一屏：它的段顶永远到不了页签下沿，靠「到底即最后一段」兜底，
        // 否则点「基金」滚到底、页签却还亮着「研究」。
        if (y + window.innerHeight >= document.documentElement.scrollHeight - 2) {
          next = SEGS[SEGS.length - 1];
        }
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

  // 项目段的搜索 / 赛道变了 → 回段顶（内容缩短后浏览器会把滚动夹到新底部，落到后面的段）
  const resetProjectsTop = () => {
    const landing = Math.max(0, Math.round(segTop('projects') - tabsHRef.current));
    if (window.scrollY > landing + 1) window.scrollTo(0, landing);
  };

  const goSeg = (key) => {
    if (typeof window !== 'undefined') {
      (window.__goSegLog || (window.__goSegLog = [])).push([key, segTop(key), tabsHRef.current]);
    }
    window.scrollTo(0, segLanding(key));
    setSeg(key);
    if (focusRef.current !== key && replaceNavigate) replaceNavigate(`#${key}`);
  };

  const counts = {
    events: { n: getLiveEvents().length, label: t('场路演') },
    projects: { n: getLiveProjects().length, label: t('个过往项目') },
    insights: { n: INSIGHTS.length, label: t('篇研究') },
    funds: piOk ? { n: funds.filter((f) => f.status === 'open').length, label: t('只基金') } : { n: null, label: null },
  };

  const active = counts[seg] || counts.events;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <DiscoverHeader
          navigate={navigate}
          current={seg}
          onChange={goSeg}
          count={active.n}
          countLabel={active.label}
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
          <div className="hb-feed-seg" data-seg="events" ref={(el) => { segEls.current.events = el; }}>
            <EventsFeed navigate={navigate} isLoggedIn={isLoggedIn} />
          </div>

          <div className="hb-feed-seg" data-seg="projects" ref={(el) => { segEls.current.projects = el; }}>
            <ProjectsFeed
              navigate={navigate}
              setToast={setToast}
              isLoggedIn={isLoggedIn}
              onContentChange={resetProjectsTop}
            />
          </div>

          <div className="hb-feed-seg" data-seg="insights" ref={(el) => { segEls.current.insights = el; }}>
            <InsightsFeed navigate={navigate} />
          </div>

          <div className="hb-feed-seg" data-seg="funds" ref={(el) => { segEls.current.funds = el; }}>
            <FundsShelf navigate={navigate} piOk={piOk} />
          </div>

          <div className="hb-listend">— {t('到底了')} —</div>
        </div>
      </div>
    </div>
  );
}
