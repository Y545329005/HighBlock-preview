// 项目卡的默认顺序（2026-12-10 抽出成一处）
//
// 规则：精选在前，其余按 rank；已确认 PI 的视图里精选内部再按可行动性
// （可认购 → 额度已满 → 已结束）排序，非 PI 不按可认购优先——那是可行动性暗示。
//
// 为什么抽出来：探索页路演段尾的项目预告与项目档案页都要这份顺序，
// 各写一遍迟早出现「同一个项目在两个列表里的位次不一样」。
import { projectStatusOf } from '../mock/data';

const STATUS_ORDER = { open: 0, wait: 1, ended: 2 };

export function orderProjectList(list, piOk) {
  const featured = list.filter((p) => p.featured);
  if (piOk) {
    featured.sort((a, b) => STATUS_ORDER[projectStatusOf(a.id)] - STATUS_ORDER[projectStatusOf(b.id)]);
  }
  return [...featured, ...list.filter((p) => !p.featured)];
}
