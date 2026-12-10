// 探索四段（2026-12-01 壳层；12-05 增「研究」；12-10 增「基金」）：同属一级「探索」。
// 记住上次停留的段——底部导航点「探索」回到那一段，而不是永远跳回第一段。
// 只在会话内记忆（模块级），不写 localStorage：浏览位置不属于业务数据。
// 2026-12-10 换序（老板口径）：路演排第一，默认落路演。理由不是数据量，而是
// 「现在能参加的事」比「过往档案」更该占第一屏；路演列表末尾自动接 6 张项目卡，
// 滑到底继续追加，项目档案因此不必单独抢第一个页签。
const SEGMENTS = ['events', 'projects', 'insights', 'funds'];
let last = 'events';

export function getDiscoverSegment() {
  return last;
}

export function setDiscoverSegment(seg) {
  if (SEGMENTS.includes(seg)) last = seg;
}

export function isDiscoverPath(path) {
  return SEGMENTS.includes(path);
}
