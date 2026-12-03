// 风险测评题目与档位说明（2026-12-03）：
// 题目文案与页面分离；key 为简体原文，繁体/英文在 i18n 词典。
export const RISK_QUESTIONS = [
  {
    key: 'experience',
    q: '您的投资经验有多久？',
    options: [
      { label: '少于 1 年', score: 1 },
      { label: '1–3 年', score: 2 },
      { label: '3–5 年', score: 3 },
      { label: '5 年以上', score: 4 },
    ],
  },
  {
    key: 'loss',
    q: '您能接受的最大本金亏损是？',
    options: [
      { label: '不能接受亏损', score: 1 },
      { label: '10% 以内', score: 2 },
      { label: '10%–30%', score: 3 },
      { label: '30% 以上', score: 4 },
    ],
  },
  {
    key: 'horizon',
    q: '您的投资期限通常是？',
    options: [
      { label: '1 年以内', score: 1 },
      { label: '1–3 年', score: 2 },
      { label: '3–5 年', score: 3 },
      { label: '5 年以上', score: 4 },
    ],
  },
  {
    key: 'knowledge',
    q: '您对私募基金与另类投资的了解？',
    options: [
      { label: '有限', score: 1 },
      { label: '一般', score: 2 },
      { label: '良好', score: 3 },
      { label: '专业', score: 4 },
    ],
  },
  {
    key: 'stability',
    q: '您的收入与资产稳定性？',
    options: [
      { label: '不稳定', score: 1 },
      { label: '一般', score: 2 },
      { label: '稳定', score: 3 },
      { label: '非常稳定', score: 4 },
    ],
  },
  {
    key: 'drawdown',
    q: '持仓下跌 20% 时，您更可能？',
    options: [
      { label: '立即卖出', score: 1 },
      { label: '部分卖出', score: 2 },
      { label: '继续持有', score: 3 },
      { label: '加仓', score: 4 },
    ],
  },
];

export const RISK_COVERAGE = {
  1: '低风险产品',
  2: '中低风险及以下产品',
  3: '中风险及以下产品',
  4: '中高风险及以下产品',
  5: '高风险及以下产品',
};
