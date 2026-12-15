// 赛道 slug（2026-12-05）
//
// 中文赛道名直接进 hash 会在分享/复制时被百分号编码，可读性差且不同浏览器还原不一致。
// 这里用固定表把 12 个赛道映射成 ASCII slug；新增赛道时同步补一行，未知 slug 回落研究列表。
export const SECTOR_SLUGS = {
  '芯片与算力': 'chips',
  '机器人': 'robotics',
  'AI': 'ai',
  '航空航天': 'aerospace',
  '其他': 'other',
  '互联网': 'internet',
  '先进制造': 'advanced-manufacturing',
  '电子与材料': 'electronics-materials',
  '医疗健康': 'healthcare',
  '交易与金融': 'fintech',
  '新能源': 'new-energy',
  '企业服务': 'enterprise',
};

// 项目主数据契约：sector 的封闭枚举（顺序即后台选项与筛选顺序）。
export const SECTOR_NAMES = Object.keys(SECTOR_SLUGS);


const BY_SLUG = Object.fromEntries(
  Object.entries(SECTOR_SLUGS).map(([name, slug]) => [slug, name]),
);

export function sectorSlug(name) {
  return SECTOR_SLUGS[name] || '';
}

export function sectorBySlug(slug) {
  return BY_SLUG[slug] || '';
}
