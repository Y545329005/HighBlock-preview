// 赛道筛选交接（2026-12-05）
//
// 项目页是列表页，没有 query 路由；赛道详情点「查看全部项目」要带着赛道过去，
// 又不能改 hash 结构。用一次性的 localStorage 键交接：写入 → 跳转 → 项目页读一次即清，
// 失败（隐私模式）时退回「全部」，不阻断跳转。
export const SECTOR_FILTER_KEY = 'hbtc-sector-filter';

export function setSectorFilter(sector) {
  try { localStorage.setItem(SECTOR_FILTER_KEY, String(sector)); } catch (e) { /* ignore */ }
}

export function takeSectorFilter() {
  try {
    const v = localStorage.getItem(SECTOR_FILTER_KEY);
    if (v) localStorage.removeItem(SECTOR_FILTER_KEY);
    return v || '';
  } catch (e) {
    return '';
  }
}
