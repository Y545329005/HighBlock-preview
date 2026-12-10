// 探索三段（2026-12-01 壳层；2026-12-05 增「研究」）：路演 / 项目 / 研究同属一级「探索」。
// 记住上次停留的段——底部导航点「探索」回到那一段，而不是永远跳回项目。
// 只在会话内记忆（模块级），不写 localStorage：浏览位置不属于业务数据。
// 2026-12-02 换序：项目在前——探索第一屏展示 72 份档案（唯一不可替代的资产），
// 路演只有个位数且大半已结束。默认落点同步改，避免「顺序换了但点探索还进路演」。
const SEGMENTS = ['projects', 'events', 'insights', 'funds'];
let last = 'projects';

export function getDiscoverSegment() {
  return last;
}

export function setDiscoverSegment(seg) {
  if (SEGMENTS.includes(seg)) last = seg;
}

export function isDiscoverPath(path) {
  return SEGMENTS.includes(path);
}
