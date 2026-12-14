// 首页运营位选品（2026-12-14 · 双格）
//
// 双格只放「两条性质不同」的内容：
//   时间敏感（最近一场还没结束的路演）× 可行动（正在开放认购的项目）。
// 两件同类放一起，用户要在两个里比，运营位就退化成货架。
//
// 身份决定可见内容（PI 分级，2026-12-06）：非 PI / 游客只拿公开层
// （研究观点 + 路演预告），永远不出现「可认购 / 额度已满」。
// 页面只负责渲染，不在 JSX 里做资格判断——这里返回什么就渲染什么。
import {
  getLiveEvents, getLiveProjects, projectStatusOf,
  getPiStatusForUser, PI_STATUS, currentUser,
} from '../mock/data';
import { INSIGHTS } from '../mock/insights';

const DAY = 24 * 60 * 60 * 1000;

/** 路演开始时刻；缺日期/时间的记录返回 null（后台新建未填完整的场次不参与选品）。 */
function eventStart(event) {
  if (!event?.date) return null;
  const [y, m, d] = event.date.split('-').map(Number);
  const start = String(event.time || '').split('-')[0].split(':').map(Number);
  if ([y, m, d, start[0], start[1]].some(Number.isNaN)) return null;
  return new Date(y, m - 1, d, start[0], start[1]);
}

/** 未开始 + 正在进行；已结束的不进首页（预告位只讲「还赶得上」的）。 */
export function isUpcomingEvent(event) {
  if (!event || event.status !== 'upcoming') return false;
  const start = eventStart(event);
  return Boolean(start) && start.getTime() >= Date.now() - DAY;
}

const byRank = (a, b) => (a.rank ?? 999) - (b.rank ?? 999);

function pickProject(status) {
  return getLiveProjects()
    .filter((p) => projectStatusOf(p.id) === status)
    .sort(byRank)[0] || null;
}

/**
 * @returns {{ piOk: boolean, cards: Array<object> }} cards 0–2 条，顺序即展示顺序
 */
export function getHomeOps({ isLoggedIn = true, userId = currentUser.id } = {}) {
  const piOk = isLoggedIn && getPiStatusForUser(userId) === PI_STATUS.APPROVED;

  const event = getLiveEvents()
    .filter(isUpcomingEvent)
    .sort((a, b) => eventStart(a) - eventStart(b))[0] || null;

  const project = piOk ? (pickProject('open') || pickProject('wait')) : null;

  const insights = [...INSIGHTS]
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const cards = [];
  const push = (card) => {
    if (!card || cards.length >= 2) return;
    if (cards.some((c) => c.key === card.key)) return;
    cards.push(card);
  };

  if (piOk) {
    // PI：先「能报名」再「能认购」。
    if (event) push({ key: `event:${event.id}`, kind: 'event', event });
    if (project) {
      push({
        key: `project:${project.id}`,
        kind: 'project',
        project,
        status: projectStatusOf(project.id),
      });
    }
  } else {
    // 公开层：研究可读，路演只有预告（详情仍由 PI 门接住）。
    if (insights[0]) push({ key: `insight:${insights[0].id}`, kind: 'insight', insight: insights[0] });
    if (event) push({ key: `event:${event.id}`, kind: 'event', event });
  }

  // 补位：不足两格用研究观点填满；仍不足就只渲染一格（不重复、不硬凑）。
  insights.forEach((n) => push({ key: `insight:${n.id}`, kind: 'insight', insight: n }));

  return { piOk, cards };
}
