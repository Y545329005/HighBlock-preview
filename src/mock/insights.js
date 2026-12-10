// 研究观点（2026-12-05）
//
// 与 projectProfiles 一样，这是内容层：正文是 { zh, en } 双语对，不是 i18n 词条。
// 放独立文件而不是 data.js 的原因：
//   1) 内容由投研/市场维护，结构上不是业务实体，不进主快照；
//   2) 避免每加一篇文章就动 STATE_VERSION 或发布指纹。
//
// 口径：只写观察与判断依据，不写目标价、不预测收益、不使用「建议买入」类表述。
// 上线前需经 RO 审阅；本文件目前是 3 篇样板，用于把「研究」栏目跑通。
export const INSIGHTS = [
  {
    id: 'i1',
    date: '2026-11-28',
    // PDF 体积（2026-12-10）：邮件交付按附件上限分流——超上限改发网页阅读链接。
    pdfSizeMb: 2.4,
    sectors: ['芯片与算力', 'AI'],
    projects: ['p1', 'p4'],
    title: {
      zh: '算力鏈的下一段：從芯片到電力',
      en: 'Compute, beyond the chip',
    },
    summary: {
      zh: '算力供給的瓶頸正從製程轉向電力、散熱與併網排隊，這改變了 AI 基礎設施項目的估值方式。',
      en: 'The constraint on compute is shifting from process nodes to power, cooling and grid queues — which changes how AI infrastructure is valued.',
    },
    body: [
      {
        h: { zh: '瓶頸轉移', en: 'The constraint moves' },
        p: {
          zh: '過去兩年，市場主要關注製程與先進封裝的產能。隨着單機櫃功率密度上升，資料中心的電力接入、冷卻能力與併網排隊時間，開始成為交付週期裡更難壓縮的一段。芯片可以提前下單，電力容量卻需要更長的審批與工程周期。',
          en: 'For two years the market watched process nodes and advanced packaging capacity. As rack power density rises, grid connection, cooling and interconnection queues have become the harder part of the delivery cycle. Chips can be ordered ahead; power capacity cannot be permitted any faster.',
        },
      },
      {
        h: { zh: '對投資含義的影響', en: 'What it means for investment' },
        p: {
          zh: '具備電力資源、長期合約與工程交付能力的基礎設施公司，收入可見度通常高於單純的芯片設計公司；代價是資本開支強度更高、回報周期更長。兩類公司的風險結構不同，不能只用「AI 概念」放在同一把尺上比較。',
          en: 'Infrastructure companies with power, long-term contracts and delivery capability tend to have more visible revenue than pure chip designers — at the cost of heavier capex and longer payback. The two carry different risk structures and should not be measured with one AI-themed ruler.',
        },
      },
      {
        h: { zh: '可觀察的指標', en: 'What to watch' },
        p: {
          zh: '併網時間、PUE（能源使用效率）、長約覆蓋率與客戶集中度。這些指標在公開披露中並不完全可得，缺失時應按「未知」處理，而不是按樂觀情形補齊。',
          en: 'Interconnection timing, PUE, contracted coverage and customer concentration. These are not always disclosed; when missing, treat them as unknown rather than filling in the optimistic case.',
        },
      },
    ],
    sources: [
      { zh: '公司公開披露與行業公告', en: 'Company disclosures and industry filings' },
    ],
  },
  {
    id: 'i2',
    date: '2026-11-12',
    pdfSizeMb: 12.8,
    sectors: ['其他', '互联网'],
    projects: ['p1', 'p2'],
    title: {
      zh: 'Pre-IPO 定價的錨在哪裡',
      en: 'Where the Pre-IPO anchor sits',
    },
    summary: {
      zh: '二級交易、最近一輪融資與公開市場可比公司，三個錨點經常互相矛盾；理解差異比記住價格更重要。',
      en: 'Secondary trades, the last primary round and listed comparables often disagree. Understanding why matters more than remembering a price.',
    },
    body: [
      {
        h: { zh: '三個錨點', en: 'Three anchors' },
        p: {
          zh: '最近一輪融資反映的是當時的一級市場供需，二級交易反映的是當下的流動性折價，公開市場可比公司反映的是每日波動的估值倍數。三者時間尺度不同，直接平均沒有意義。',
          en: 'The last primary round reflects supply and demand at that moment; secondary trades reflect today’s liquidity discount; listed comparables reflect daily multiples. They operate on different time scales, and averaging them is meaningless.',
        },
      },
      {
        h: { zh: '折價從哪來', en: 'Where the discount comes from' },
        p: {
          zh: '折價通常來自三處：不能隨時賣、資訊不對稱、以及交易對手方的議價能力。把折價全部歸因於「公司變差」，會誤讀一個本來就缺乏流動性的市場。',
          en: 'Discounts usually come from three places: illiquidity, information asymmetry and the bargaining power of the counterparty. Reading every discount as “the company got worse” misreads a market that was never liquid.',
        },
      },
      {
        h: { zh: '我們的邊界', en: 'Our boundary' },
        p: {
          zh: '本頁只陳述定價錨點的差異，不提供目標價，也不判斷某一個錨點是「正確」的。具體項目的交易結構與費用，以該項目的檔案與協議為準。',
          en: 'This page describes the differences between anchors. It offers no target price and does not declare one anchor “correct”. Deal structure and fees for any project are governed by that project’s profile and agreement.',
        },
      },
    ],
    sources: [
      { zh: '公開融資公告與二級市場交易資料', en: 'Public financing announcements and secondary market data' },
    ],
  },
  {
    id: 'i3',
    date: '2026-10-30',
    pdfSizeMb: 3.1,
    sectors: ['交易与金融', '互联网'],
    projects: ['p3', 'p8'],
    title: {
      zh: '二級份額的流動性折價',
      en: 'The liquidity discount on secondary stakes',
    },
    summary: {
      zh: '折價是對「不能隨時賣」的補償，不是對公司質量的判斷。把兩件事分開，才看得清交易是否合理。',
      en: 'A discount compensates for not being able to sell at will; it is not a verdict on the company. Separating the two is how a deal gets judged.',
    },
    body: [
      {
        h: { zh: '折價的來源', en: 'Where the discount comes from' },
        p: {
          zh: '私募股權沒有連續報價，賣方要在一個明確的時間點找到買方。買方承擔了搜尋成本、盡調成本與持有期的不確定性，折價是對這些成本的補償。',
          en: 'Private equity has no continuous quote. A seller must find a buyer at a specific moment. The buyer bears search costs, diligence costs and holding-period uncertainty; the discount compensates for those.',
        },
      },
      {
        h: { zh: '對持有人的意義', en: 'What it means for holders' },
        p: {
          zh: '同一家公司在不同時間點的二級成交價可以相差很大，原因往往不在公司本身，而在賣方有多急、買方有多少選擇。看到一個低價成交，先問「這是誰在什麼約束下賣的」。',
          en: 'Secondary prints in the same company can differ widely over time, often because of how urgently the seller needs out and how many buyers are around — not because the company changed. Before reading a low print, ask who sold under what constraint.',
        },
      },
      {
        h: { zh: '邊界', en: 'Boundary' },
        p: {
          zh: '流動性折價沒有一個標準百分比。任何把它說成固定公式的說法，都忽略了交易結構、資訊權利與時間窗口的差異。',
          en: 'There is no standard percentage for a liquidity discount. Any claim of a fixed formula ignores differences in structure, information rights and timing.',
        },
      },
    ],
    sources: [
      { zh: '行業研究與公開交易資料', en: 'Industry research and public transaction data' },
    ],
  },
];

export function getInsight(id) {
  return INSIGHTS.find((i) => i.id === id) || null;
}
