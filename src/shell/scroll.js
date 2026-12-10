// 探索 feed 的滚动记忆（2026-12-10）
//
// 路演与项目合成一条滚动后，列表是「7 场 + 72 份档案」，进详情再返回时 App 的统一
// `scrollTo(0,0)` 会把人甩回顶部。这里补一条模块级记忆，回到同一个段时还原。
//
// 记在**滚动时**而不是卸载时：路由切换的提交阶段 DOM 先换掉，文档变矮，浏览器会把
// scrollY 夹到 0——等到组件卸载（passive cleanup）再读，拿到的永远是 0。
//
// 只记一条、10 分钟内有效：不写 localStorage（浏览位置不属于业务数据），
// 超时作废（隔很久再从底栏点「探索」应该回到段落起点，而不是上次偶然停的位置）。
const TTL = 10 * 60 * 1000;

let saved = null;

const norm = (full) => String(full || '').replace(/^#/, '');

export function rememberScroll(full, y) {
  const key = norm(full);
  if (!key) return;
  saved = { key, y: Math.max(0, Math.round(y || 0)), at: Date.now() };
}

// 只读、不消费：React 严格模式在开发环境会把挂载 effect 跑两遍（mount → cleanup → mount），
// 第一次取走值后第二次会落回起点；而且「读一次就作废」在这里本来也没有语义收益——
// 下一次滚动会用新位置覆盖它。
export function readScroll(full) {
  if (!saved) return null;
  const key = norm(full);
  if (saved.key !== key || Date.now() - saved.at > TTL) return null;
  return saved.y;
}

export function clearScroll() {
  saved = null;
}
