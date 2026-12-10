import {
  getLiveEvents,
  isEventRegistered,
  isEventLive,
  getPiStatusForUser,
  PI_STATUS,
  currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbCover, HbEmpty, HbNote, HbPill } from '../ui/components';

// 路演段列表（2026-12-01 按稿重做；2026-12-08 方案 B：列表预告公开、详情 PI 锁定）
//
// 2026-12-10 第二轮：从整页拆成「段」——探索把路演与项目合成一条滚动（DiscoverFeed），
// 页头与页签由外层统一渲染。这里只负责列表本身，不再渲染页头、也不再在段尾重复一遍项目档案
// （上一版把 72 条档案铺在路演后面，等于把「项目」页签的内容抄了一遍）。
//
// 结构上的四条（沿用）：
// 1. 不做筛选、不按状态分栏——现存路演只有个位数，两个控件换来的是两条空轨道；
//    状态改成卡片上的一枚标签（即將開始 / 進行中 / 已結束），往期自然沉到列表末尾。
// 2. 卡片字段：时间（含起止）→ 形式 · 人数；不加图标也不加地址——文字本身够清楚。
// 3. 排序按「可行动性」：进行中 → 即将开始（最近在前）→ 往期（最近结束在前）。
// 4. 整张卡可点，右下「活動詳情 ›」只是动作的视觉落点；
//    非 PI 用户（含游客）列表全量可见，但卡片是预告形态，详情由 PiPageLock 整页锁定接管。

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

export default function EventsFeed({ navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();

  // 2026-12-08 方案 B：列表对非 PI（含游客）全量可见——活动预告（标题 + 状态 +
  // 时间 + 形式）不构成招揽；详情与报名仍是 PI 门（EventDetail 的 PiPageLock）。
  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  const visibleEvents = getLiveEvents();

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
    <>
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
    </>
  );
}
