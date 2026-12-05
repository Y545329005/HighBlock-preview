// 项目动态（2026-12-05）
//
// 持仓详情的时间线来源有三类：
//   1) 本文件的运营条目（业务进展 / 产品 / 上市计划）；
//   2) 分红记录（dividendRecords，已有日期与金额）；
//   3) 估值日（holdings.lastUpdated）。
// 只有第 1 类需要人维护，所以单独放内容文件，避免与主快照、发布指纹纠缠。
//
// 口径：只写公司已公开或已发生的事实，不写预测；没有日期的进展不要塞进来——
// 时间线一旦出现「近期」，读者就无法判断新旧。
export const PROJECT_UPDATES = {
  p1: [
    {
      id: 'pu-p1-1',
      date: '2026-10-05',
      type: 'business',
      title: {
        zh: '企業端產品新增合規選項',
        en: 'Enterprise products add compliance options',
      },
      body: {
        zh: '公司公開資料顯示，企業版產品線新增資料駐留與合規配置，面向受監管行業的部署需求。',
        en: 'Public materials show the enterprise line added data-residency and compliance options for regulated industries.',
      },
    },
  ],
  p4: [
    {
      id: 'pu-p4-1',
      date: '2026-11-20',
      type: 'product',
      title: {
        zh: '新一代開源模型發布',
        en: 'New open-weight model released',
      },
      body: {
        zh: '公司發布新一代開源模型，並同步擴展企業端 API 服務；具體商用條款以公司公告為準。',
        en: 'The company released a new open-weight model and expanded its enterprise API; commercial terms follow its announcements.',
      },
    },
    {
      id: 'pu-p4-2',
      date: '2026-08-12',
      type: 'product',
      title: {
        zh: '開發者平台新增多模態接口',
        en: 'Developer platform adds multimodal endpoints',
      },
      body: {
        zh: '開發者平台新增多模態接口，企業客戶可按用量計費接入。',
        en: 'The developer platform added multimodal endpoints, billed by usage for enterprise customers.',
      },
    },
  ],
};

export function updatesForProject(projectId) {
  return (PROJECT_UPDATES[projectId] || []).slice();
}
