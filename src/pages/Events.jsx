import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import {
  getLiveEvents,
  getLiveProjects,
  isEventRegistered,
  isEventLive,
  getPiStatusForUser,
  PI_STATUS,
  currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import DiscoverHeader from '../components/DiscoverHeader';
import ProjectCard from '../components/ProjectCard';
import { orderProjectList } from '../lib/projectOrder';
import { HbCover, HbEmpty, HbNote, HbPill } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 路演（2026-12-01 按稿重做；2026-12-08 方案 B：列表预告公开、详情 PI 锁定）
//
// 结构上的五条：
// 1. 不做筛选、不按状态分栏——现存路演只有个位数，两个控件换来的是两条空轨道；
//    状态改成卡片上的一枚标签（即將開始 / 進行中 / 已結束），往期自然沉到列表末尾。
// 2. 卡片字段：时间（含起止）→ 形式 · 人数；不加图标也不加地址——文字本身够清楚，
//    地址只在详情页。
// 3. 排序按「可行动性」：进行中 → 即将开始（最近在前）→ 往期（最近结束在前）。
// 4. 整张卡可点，右下「活動詳情 ›」只是动作的视觉落点，不再是一个单独的按钮。
// 5. 非 PI 用户（含游客）列表全量可见，但卡片是「预告形态」：只放标题 + 状态 +
//    时间 + 形式，不渲染人数、地址与报名态；动作词「認證後查看」，点卡片进
//    #event/:id，由 EventDetail 的 PiPageLock 整页锁定接管（合规口径：活动预告
//    不构成招揽，详情节点必须是 PI 门，见 2026-12-08 方案 B 拍板）。

// 本地当天，YYYY-MM-DD。日期字符串按字典序比较即可，不必转 Date
function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 结束判定独立于 status：后台建的场次可能日期已过但状态还是 upcoming
function hasEnded(e) {
  if (e.status === 'past') return true;
  if (!e.date) return false;
  const today = todayStr();
  if (e.date < today) return true;
  if (e.date > today) return false;
  const [, end] = String(e.time || '').split('-');
  if (!end) return false;
  const [h, m] = end.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return false;
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes() > h * 60 + m;
}

const startKey = (e) => `${e.date || ''} ${String(e.time || '').split('-')[0]}`;

// 段尾项目预告（2026-12-10 老板口径）：路演是探索第一屏，滑完自动接项目档案。
// 首屏 6 张（2 宽 + 4 窄），哨兵进入视口前 200px 再追加 12 张，直到 72 条全出；
// 顺序与项目档案页共用 lib/projectOrder，同一个项目不会在两页排两个位次。
const PROJECT_PREVIEW = 6;
const PROJECT_STEP = 12;
export default function Events({ navigate, embed = false, goBack, isLoggedIn = true, setToast }) {
  const { t, lang } = useLang();

  const liveEvents = getLiveEvents();

  // 2026-12-08 方案 B：列表对非 PI（含游客）全量可见——活动预告（标题 + 状态 +
  // 时间 + 形式）不构成招揽；详情与报名仍是 PI 门（EventDetail 的 PiPageLock）。
  // 预告卡形态见 renderEvent 内的 piOk 分支。
  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  // 段尾的项目档案：首屏 6 张，往下自动追加（2026-12-10）。
  const projectAll = orderProjectList(getLiveProjects(), piOk);
  const [shown, setShown] = useState(PROJECT_PREVIEW);
  // 星标住在卡片内部，页面不重渲染时它会留在原地（2026-12-02 实测同一坑）。
  const [, setFavTick] = useState(0);
  const moreRef = useRef(null);
  const hasMore = shown < projectAll.length;
  useEffect(() => {
    const el = moreRef.current;
    if (!el || !hasMore) return undefined;
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        setShown((n) => Math.min(n + PROJECT_STEP, projectAll.length));
      }
    }, { rootMargin: '200px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, projectAll.length]);
  const visibleEvents = liveEvents;

  // 两组方向相反：还没到的按「最近在前」排（越近越该先看到），
  // 已经结束的按时间倒序（最近结束的往期排在最前面）
  const list = [...visibleEvents].sort((a, b) => {
    const ae = hasEnded(a);
    const be = hasEnded(b);
    if (ae !== be) return ae ? 1 : -1;
    return ae ? startKey(b).localeCompare(startKey(a)) : startKey(a).localeCompare(startKey(b));
  });

  const dateLine = (e) => {
    const d =
      lang === 'en'
        ? `${e.date.slice(5, 7)}/${e.date.slice(8, 10)}`
        : `${e.date.slice(5, 7)}${t('月')}${e.date.slice(8, 10)}${t('日')}`;
    const [start, end] = String(e.time || '').split('-');
    return end ? `${d} · ${start}–${end}` : `${d} · ${start}`;
  };

  const renderEvent = (e, i) => {
    const live = isEventLive(e);
    const done = hasEnded(e);
    const registered = isLoggedIn && isEventRegistered(e.id);
    const go = () => navigate(`#event/${e.id}`);
    return (
      <article
        key={e.id}
        className="hb-itemcard hb-itemcard--tap"
        role="button"
        tabIndex={0}
        aria-label={t(e.title)}
        onClick={go}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            go();
          }
        }}
      >
        <HbCover
          small
          bare
          accent={(i % 5) + 1}
          image={e.coverImage || undefined}
          name={t(e.title)}
        />
        <div className="hb-itemcard-body">
          <p className="hb-itemcard-when">
            {dateLine(e)}
            <span className="hb-itemcard-state">
              {live ? (
                <HbPill tone="warn">
                  <i className="hb-live-dot" aria-hidden="true" />
                  {t('进行中')}
                </HbPill>
              ) : null}
              {done ? <HbPill>{t('已结束')}</HbPill> : null}
              {!live && !done ? <HbPill tone="gold">{t('即将开始')}</HbPill> : null}
              {piOk && registered ? <HbPill tone="ok">{t('已报名')}</HbPill> : null}
            </span>
          </p>
          <p className="hb-itemcard-meta">
            <span>{e.type === 'online' ? t('线上会议') : t('线下活动')}</span>
            {piOk && e.registered > 0 ? (
              <span>
                {e.capacity == null
                  ? t('{} 人报名').replace('{}', e.registered)
                  : t('{}/{} 人报名').replace('{}', e.registered).replace('{}', e.capacity)}
              </span>
            ) : null}
            <span className="hb-itemcard-go" aria-hidden="true">
              {piOk ? t('活动详情') : t('认证后查看')}
              <i>›</i>
            </span>
          </p>
        </div>
      </article>
    );
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <DiscoverHeader
          navigate={navigate}
          current="events"
          count={list.length}
          countLabel={t('场路演')}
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
          <HbNote sub={piOk
            ? t('报名不构成认购、投资承诺或专业投资者资格核实。')
            : t('以下为活动预告，详情与报名须完成专业投资者认证。')}
          >
            {piOk ? t('本活动仅限专业投资者参与') : t('项目路演仅限专业投资者参与')}
          </HbNote>

          {list.length > 0 ? (
            <div className="hb-cardlist">{list.map(renderEvent)}</div>
          ) : (
            <HbEmpty title={t('暂无路演')} />
          )}
          {projectAll.length > 0 ? (
            <section className="hb-ev-projects" aria-label={t('过往项目')}>
              <div className="hb-ev-projects-head">
                <h2>{t('过往项目')}</h2>
                <button type="button" onClick={() => navigate('#projects')}>
                  {t('查看全部')}
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </div>
              <div className="hb-wall">
                {projectAll.slice(0, shown).map((p, i) => (
                  <ProjectCard
                    key={p.id}
                    project={p}
                    wide={i < 2}
                    navigate={navigate}
                    setToast={setToast}
                    onToggle={() => setFavTick((n) => n + 1)}
                    isLoggedIn={isLoggedIn}
                  />
                ))}
              </div>
              {hasMore ? (
                <div className="hb-ev-sentinel" ref={moreRef} aria-hidden="true" />
              ) : (
                <div className="hb-listend">— {t('到底了')} —</div>
              )}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
