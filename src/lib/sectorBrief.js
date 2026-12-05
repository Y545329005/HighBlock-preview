import { contentText } from '../mock/data';

// 赛道聚合（2026-12-05）
//
// 一份数据，两处用：赛道详情页的数据格、研究栏目里的赛道简报卡片。
// 只看已有字段（sector / dossier.region / dossier.deal.stage / dossier.deal.type），
// 不写 12 段人工文案——项目一变，简报跟着变。
export function collectSector(sector, projects, lang) {
  const items = projects.filter((p) => p.sector === sector);

  const countBy = (pick) => {
    const map = new Map();
    items.forEach((p) => {
      const key = pick(p) || '—';
      map.set(key, (map.get(key) || 0) + 1);
    });
    return [...map.entries()]
      .filter(([k]) => k !== '—')
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));
  };

  const regions = countBy((p) => contentText(p.dossier?.region, lang));
  const stages = countBy((p) => contentText(p.dossier?.deal?.stage, lang));
  const types = countBy((p) => contentText(p.dossier?.deal?.type, lang));

  return {
    items,
    count: items.length,
    regions,
    stages,
    types,
    topRegion: regions[0] || null,
    topStage: stages[0] || null,
    topType: types[0] || null,
  };
}
