import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, FileText } from 'lucide-react';
import NavChart from '../components/NavChart';
import AgreementModal from '../components/AgreementModal';
import {
  funds, getPiStatusForUser, PI_STATUS, currentUser,
  fundRangeReturns, getHoldings, getHoldingRedeemInfo, formatShares, formatExactAmount, FUND_FEE_RATE,
  fundMonthsLabel, formatFundSize, logPiContentView, getFundDocAsset,
} from '../mock/data';
import { useLang } from '../i18n';

import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';

// 基金详情（2026-10-28 决策档案改版 · 对抗性审查后定稿）
// 页面按投资者真实决策顺序排列：这是什么 → 钱怎么进出 → 凭什么信 → 下一步。
// 与列表页 p-funds-* 同一套视觉语言（白卡、左对齐、细线分隔、tabular-nums），不复用也不修改列表样式。
//
// 审查中定下的几条硬规则（改前请先读）：
// 1) 目标回报（8-10%）用墨色而非品牌蓝/绿色：它是「承诺口径」，与实际净值表现不是同一类事实；
//    实际收益才用涨跌色。列表页仍为蓝（另一会话在同一模块改动，本轮不动，属已接受的跨页不一致）。
// 2) 不标「年化」，不把目标回报折算成金额（「100 万 → 108 万」＝捏造预期收益）。
// 3) 认购费/赎回费从 FUND_FEE_RATE 派生，economics 只存管理费/表现费——账务与展示必须同源。
// 4) 第三方机构（托管/行政/审计）缺值显示「详见基金文件」，原型不编造具名机构（审核会逐一点名核查）。
// 5) 基金文件没有 url 时不渲染成按钮：点了没反应的死链比不提供更糟。
// 6) 合规声明整句收成单个 i18n key，文案调整只换词条、不动结构（口径见待确认清单 C-06）。

const RISK_HIGH = '高风险';

// 主要风险（共用 3 条）：4 只产品同为封闭式私募基金，风险结构相同；
// 逐只编写风险文案没有法务来源，等基金文件到位后再差异化（示意占位）
const KEY_RISKS = [
  '流动性风险：锁定期内不可转让、不可赎回，提前退出须管理人书面同意。',
  '估值风险：非上市资产按管理人估值，处置价可能与估值存在差异。',
  '汇率风险：非 HKD 计价份额受汇率波动影响，汇兑损益由投资者承担。',
];

// 8-10% → 8–10%（区间号用 en dash，中英文都通）
const prettyReturn = (v) => String(v).replace(/(\d)-(\d)/g, '$1–$2');
// 费率：0.01 → 1.00%，0 → 0%
// 费率一律两位小数：`rate ? ... : '0%'` 会让 0% 逃出格式，同一行出现「1.00% · 0%」
const pct = (rate) => (rate == null ? '-' : `${(rate * 100).toFixed(2)}%`);
// 起投额是金额，走全站金额口径（2 位小数）；否则与申购页的「HKD 1,000,000.00」两种写法
const money = (amount, currency) => `${String(currency || 'HKD').toUpperCase() === 'USD' ? 'US$' : 'HK$'} ${formatExactAmount(amount)}`;
// 参与方：填了值的逐行展示，缺值显示「详见基金文件」（逐个重复同一句占位＝空区块）
// 2026-11-13：行政管理人/核数师/托管人全部按 Term Sheet 模板提级进「关键条款一览」，
// 档案卡不再承载机构信息（同一事实不在两处落地）——托管人原先只藏在折叠里，模板要求它进「参与机构」组。

// 开放日枚举 → 文案（数据层存枚举，后台将来用下拉框，不填死文本）
const OPEN_FREQ = {
  'daily': '每个营业日',
  'monthly-end': '每月最后一个营业日',
  'quarterly-start': '每季度首个营业日',
  'quarterly-end': '每季度最后营业日',
  'semi-annual-start': '每半年首个营业日',
};

// 交易节点时间线（2026-11-13 学富途）：相对轴替代表内「确认日/赎回到账」两行（净增零行）。
// 只标相对周期、不标绝对日期：季度窗口没有结算日历，凭空写日期＝图替数据说谎
// （同 NavChart「不用 Date.now() 当净值日」的约束）。
// 单节点缺值回落「详见基金文件」，不隐藏整条轨道——赎回轨道是退出机制，
// 属购买决策信息，未持仓者同样要看（富途也把卖出规则展示给未持仓者）。
function buildTimeline(fund, dealing, t) {
  const node = (label, value) => ({ label, value: value || t('详见基金文件') });
  const confirm = dealing.confirmDays != null ? `T+${dealing.confirmDays}` : null;
  const arrive = fund.redemptionDays != null ? `T+${fund.redemptionDays}` : null;
  return [
    { cap: t('申购'), nodes: [
      node(t('窗口截止'), dealing.openFrequency ? t(OPEN_FREQ[dealing.openFrequency] || '') : null),
      node(t('确认'), confirm),
      node(t('份额入账'), t('确认后计入')),
    ] },
    { cap: t('赎回'), nodes: [
      node(t('提交申请'), t('锁定期后')),
      node(t('确认'), confirm),
      node(t('预计到账日'), arrive),
    ] },
  ];
}

export default function FundDetail({ id, navigate, goBack }) {
  const { t, lang } = useLang();
  const fund = funds.find(f => f.id === id) || null;
  const pi = getPiStatusForUser(currentUser.id);
  // PI 内容访问留痕（2026-12-06）：只在确实展示了基金产品页时记录。
  useEffect(() => {
    if (fund && pi === PI_STATUS.APPROVED) {
      logPiContentView({ contentId: fund.id, contentName: fund.name, section: 'fund' });
    }
  }, [fund?.id, pi]);
  // 赎回入口只认「有没有持仓」，与 PI / 申购开放状态无关——PI 过期不该锁住卖出。
  // 同一个道理：已持有的产品即使下架也照常展示，否则持有人无法查看、无法赎回。
  const holding = fund ? (getHoldings().find(h => h.fundId === fund.id) || null) : null;
  const unavailable = !fund || (fund.status !== 'open' && !holding);
  const isSelf = fund?.source === 'self';
  const closed = !fund || fund.status !== 'open';
  const canSubscribe = pi === PI_STATUS.APPROVED && !closed;
  const redeemInfo = holding ? getHoldingRedeemInfo(holding) : null;
  const canRedeem = !!holding && redeemInfo.redeemable > 0;
  const ranges = fundRangeReturns(fund?.navSeries);
  // 首屏双数字（学富途）：左=目标回报（承诺口径），右=单位净值。
  // 净值日期只到「月」——私募是周/月估值，写到「日」是假精度。
  // 年月取最后一条净值日，不能用「今天」：净值通常上周才披露，跨月就会标错月份。
  const series = Array.isArray(fund?.navSeries) ? fund.navSeries : [];
  const lastNav = series.length ? series[series.length - 1] : null;
  const lastNavDate = fund?.navMeta?.lastNavDate || null;
  const navYm = lastNavDate ? lastNavDate.slice(0, 7) : null;
  const navCurrency = fund?.navMeta?.currency || 'HKD';

  // 基金文件直接打开全文（应用市场审核会逐份点开，这是硬要求）；
  // 文档 type 与协议 id 有一处不同名，需映射
  const [legalDoc, setLegalDoc] = useState(null);
  // 折叠（2026-10-28 二轮「学富途」）：条款细则默认收起，费用/锁定期/到账常显——
  // 页面 2036px 里条款卡占 600px，是「长」的主因；但费用与锁定期不能藏到页签里，只能同屏折叠。
  const [termsOpen, setTermsOpen] = useState(false);
  // 档案卡只有一个折叠（2026-10-28 三轮；2026-11-13 托管人迁出）：平台条款与法律文件收在展开区里，
  // 不套第二层折叠——两层折叠叠在一起，用户不知道点哪个才能找到文件。
  const [archiveOpen, setArchiveOpen] = useState(false);
  // 换基金时收起：路由只是换参数，组件实例不重建，不清的话 f1 展开的条款会带到 f3
  useEffect(() => { setTermsOpen(false); setArchiveOpen(false); }, [fund?.id]);
  const LEGAL_ID = { 'terms-of-use': 'user-agreement', 'privacy-policy': 'privacy-policy', 'risk-disclosure': 'risk-disclosure' };
  const openLegal = (type) => setLegalDoc(LEGAL_ID[type] || type);

  // 草稿 / 已下架且当前用户没有持仓 → 整页不可见。
  // 直链能看到草稿产品，等于把「还没定稿的资料」提前发给投资人；
  // 但已持仓的人必须继续看到（上面的 unavailable 已把这种情况排除）。
  if (unavailable) {
    return (
      <div className="page fund-detail-page hb-app">
        <div className="subpage-sticky">
          <div className="page-header">
            <button className="back-btn" aria-label={t('返回')} onClick={() => goBack('#funds')}>
              <ArrowLeft size={20} />
            </button>
            <h1>{t('基金详情')}</h1>
          </div>
        </div>
        <div className="card reports-note">
          <p className="text-muted text-sm">{t('该产品暂未开放，或已下架。如需了解详情请联系客户经理。')}</p>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('#funds/products')}>{t('查看其他产品')}</button>
        </div>
      </div>
    );
  }

  const parties = fund.parties || {};
  const dealing = fund.dealing || {};
  const economics = fund.economics || {};
  const fundDocs = fund.fundDocuments || [];

  return (
    <div className="page fund-detail-page hb-app">
      <div className="subpage-sticky">
        <div className="page-header">
          <button className="back-btn" aria-label={t('返回')} onClick={() => goBack('#funds')}>
            <ArrowLeft size={20} />
          </button>
          <h1>{t(fund.name)}</h1>
        </div>
      </div>

      {/* 结论卡：一句话标签行 → 目标回报 → 三条关键事实（锁定期/起投/期限） */}
      <div className="card p-fund-detail-card">
        {/* 分隔符交给 CSS ::before：英文标签会换行，DOM 里的「·」会变成行尾孤立符号 */}
        <div className="p-fund-detail-tags">
          <span className={`p-fund-detail-source ${fund.source}`}>{t(isSelf ? '自营' : '代销')}</span>
          <span>{t(fund.type)}</span>
          <span className={fund.riskLevel === RISK_HIGH ? 'p-fund-detail-risk is-high' : 'p-fund-detail-risk'}>
            {t(fund.riskLevel)}
          </span>
          <span className={closed ? 'p-fund-detail-state' : 'p-fund-detail-state is-open'}>
            <i className="p-fund-detail-dot" aria-hidden="true" />
            {closed ? t('已结束') : t('可申购')}
          </span>
        </div>

        <p className="p-fund-detail-desc">{t(fund.description)}</p>

        <div className="p-fund-detail-hero-row">
          <div className="p-fund-detail-target">
            {/* 2026-11-13：标签行只留「目标回报」，口径说明下沉到卡底脚注——
                三段小字挤一行等于没有重点（学富途上标脚注法）。returnNote 不再在此渲染。 */}
            <span className="p-fund-detail-target-label">{t(fund.returnLabel)}</span>
            <span className={`p-fund-detail-target-value${prettyReturn(t(fund.returnValue)).length > 6 ? ' is-long' : ''}`}>
              {prettyReturn(t(fund.returnValue))}
              <sup className="p-fund-detail-fn-mark">1</sup>
            </span>
          </div>
          <div className="p-fund-detail-nav">
            <span className="p-fund-detail-nav-label">{t('单位净值')} · {navCurrency} {t('份额')}</span>
            <span className="p-fund-detail-nav-value">{lastNav == null ? '—' : lastNav.toFixed(3)}</span>
            {navYm && <span className="p-fund-detail-nav-date">{t('截至')} {navYm}</span>}
          </div>
        </div>

        <div className="p-fund-detail-facts">
          <div><span>{t('锁定期')}</span><strong>{fundMonthsLabel(fund.lockMonths, t, t('无锁定'))}</strong></div>
          <div><span>{t('起投')}</span><strong>{money(fund.minInvestment, navCurrency)}</strong></div>
          <div><span>{t('期限')}</span><strong>{fundMonthsLabel(fund.termMonths, t, t('无固定期限'))}</strong></div>
        </div>

        {/* 目标回报脚注：整句一个 i18n key（同页底合规声明的纪律）；页底整段法务不动 */}
        <p className="p-fund-detail-fn"><sup>1</sup> {t('目标回报为投资目标，非收益承诺；实际收益以正式结单为准。')}</p>

        {/* 持仓降为一行静态事实（2026-10-28 五轮）：底栏已有赎回入口，这里再做一条可点卡片
            等于第二个入口。信息要留——「我持有多少、能不能卖」是持仓人看这一页的第一诉求。 */}
        {holding && redeemInfo && (
          <p className="p-fund-detail-holdingline">
            <span className="p-fund-detail-holdingline-k">{t('我的持仓')}</span>
            <strong>{formatShares(holding.shares)} {t('份')}</strong>
            <span>
              {redeemInfo.redeemable >= holding.shares
                ? `· ${t('全部可赎回')}`
                : redeemInfo.redeemable > 0
                  ? `· ${t('可赎回')} ${formatShares(redeemInfo.redeemable)} ${t('份')}`
                  : `· ${redeemInfo.earliestUnlock ? `${t('锁定期至')} ${redeemInfo.earliestUnlock}` : t('暂无可赎回份额')}`}
            </span>
          </p>
        )}
      </div>

      <div className="card p-fund-detail-card">
        <div className="p-fund-detail-cardhead">
          <h2>{t('净值走势')}</h2>
        </div>
        <NavChart
          navSeries={fund.navSeries}
          ranges={ranges}
          currency={fund.navMeta?.currency || 'HKD'}
          cadence={fund.navMeta?.cadence || 'weekly'}
          lastNavDate={fund.navMeta?.lastNavDate || null}
        />
      </div>

      {/* 关键条款一览（2026-11-13 · 按 Jackson Term Sheet 模板行序对齐）：
          会议要求「客户必看的基金资料」集中一处，不再散在两个折叠区。
          数据全部复用现有字段；机构类字段缺值显示「详见基金文件」，原型不编造具名机构。
          分组降噪：横线只表达组边界（组内行线全部移除），四组 = 发行与身份 / 参与机构 / 交易与窗口 / 费用。 */}
      <div className="card p-fund-detail-card">
        <div className="p-fund-detail-cardhead">
          <h2>{t('关键条款一览')}</h2>
        </div>

        <div className="p-fund-detail-group is-first">{t('发行与身份')}</div>
        <dl className="p-fund-detail-rows">
          <div><dt>{t('发行人 / 投资管理人')}</dt><dd className={fund.manager ? '' : 'is-empty'}>{fund.manager ? t(fund.manager) : t('详见基金文件')}</dd></div>
          <div><dt>{t('产品类型')}</dt><dd>{t(fund.type)}</dd></div>
          <div><dt>{t('底层资产')}</dt><dd className={fund.underlyingAssets ? '' : 'is-empty'}>{fund.underlyingAssets ? t(fund.underlyingAssets) : t('详见基金文件')}</dd></div>
          <div><dt>{t('投资策略')}</dt><dd className={fund.strategy ? '' : 'is-empty'}>{fund.strategy ? t(fund.strategy) : t('详见基金文件')}</dd></div>
          <div><dt>{t('合资格客户')}</dt><dd>{t('专业投资者')}</dd></div>
        </dl>

        <div className="p-fund-detail-group">{t('参与机构')}</div>
        <dl className="p-fund-detail-rows">
          <div><dt>{t('托管人')}</dt><dd className={parties.custodian ? '' : 'is-empty'}>{parties.custodian ? t(parties.custodian) : t('详见基金文件')}</dd></div>
          <div><dt>{t('行政管理人')}</dt><dd className={parties.administrator ? '' : 'is-empty'}>{parties.administrator ? t(parties.administrator) : t('详见基金文件')}</dd></div>
          <div><dt>{t('会计核数师')}</dt><dd className={parties.auditor ? '' : 'is-empty'}>{parties.auditor ? t(parties.auditor) : t('详见基金文件')}</dd></div>
        </dl>

        <div className="p-fund-detail-group">{t('交易与窗口')}</div>
        <dl className="p-fund-detail-rows">
          <div><dt>{t('申购 / 赎回币种')}</dt><dd>{(fund.currency || []).join(' · ')}</dd></div>
          <div><dt>{t('申购频率与窗口')}</dt><dd className={dealing.openFrequency ? '' : 'is-empty'}>{dealing.openFrequency ? t(OPEN_FREQ[dealing.openFrequency]) : t('详见基金文件')}</dd></div>
          {/* 最低申购金额是产品条款（静态两档），不随登录人持仓状态变——动态校验在申购页 */}
          <div>
            <dt>{t('最低申购金额')}</dt>
            <dd>{t('首笔 {} · 追加 {} 整数倍').replace('{}', money(fund.minInvestment, navCurrency)).replace('{}', money(fund.stepInvestment > 0 ? fund.stepInvestment : fund.minInvestment, navCurrency))}</dd>
          </div>
          <div><dt>{t('最低赎回数量')}</dt><dd>{money(fund.minRedemption > 0 ? fund.minRedemption : 0, navCurrency)}</dd></div>
          {/* 锁定期不可赎回已由结论卡「锁定期」+ 风险披露第一条覆盖，行内不再复述 */}
          <div><dt>{t('最短持有期')}</dt><dd>{fundMonthsLabel(fund.lockMonths, t, t('无锁定'))}</dd></div>
        </dl>

        {/* 交易节点时间线：替代表内「确认日」「赎回到账」两行（净增零行，同一事实不两处落地） */}
        <div className="p-fund-detail-tl">
          {buildTimeline(fund, dealing, t).map(row => (
            <div key={row.cap} className="p-fund-detail-tl-row">
              <span className="p-fund-detail-tl-cap">{row.cap}</span>
              <div className="p-fund-detail-tl-track">
                {row.nodes.map((n, i) => (
                  <div key={n.label} className={`p-fund-detail-tl-node${i === 0 ? ' is-first' : ''}`}>
                    <span className="p-fund-detail-tl-dot" aria-hidden="true" />
                    <span className="p-fund-detail-tl-label">{n.label}</span>
                    <span className="p-fund-detail-tl-value">{n.value}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <p className="p-fund-detail-tl-note">{t('节点为预计时间，赎回含人工处理；实际以确认单为准。')}</p>
        </div>

        {/* 费用组（模板「费用」节）：四费各占一行——挤一行会在 320px 折成三行；费用必须常显，不进折叠 */}
        <div className="p-fund-detail-group">{t('费用')}</div>
        <dl className="p-fund-detail-rows">
          <div><dt>{t('认购费')}</dt><dd>{pct(FUND_FEE_RATE.subscribe)}</dd></div>
          <div><dt>{t('赎回费')}</dt><dd>{pct(FUND_FEE_RATE.redeem)}</dd></div>
          <div>
            <dt>{t('管理费')}</dt>
            <dd className={economics.managementFeePct != null ? '' : 'is-empty'}>
              {economics.managementFeePct != null ? t('{}/年').replace('{}', `${economics.managementFeePct}%`) : t('详见基金文件')}
            </dd>
          </div>
          <div>
            <dt>{t('表现费')}</dt>
            <dd className={economics.performanceFeePct != null ? '' : 'is-empty'}>
              {economics.performanceFeePct != null ? t('{}（高水位）').replace('{}', `${economics.performanceFeePct}%`) : t('详见基金文件')}
            </dd>
          </div>
        </dl>

        {/* 投资计算器（2026-12-05）：费率在这里只列数值，回本门槛需要算——
            独立页承接四则运算，不把计算逻辑塞进产品档案。 */}
        <button
          type="button"
          className="btn-link"
          style={{ marginTop: 'var(--space-3)' }}
          onClick={() => navigate('#fee-calculator')}
        >
          {t('算一算费用与回本门槛')}
          <ChevronRight size={14} aria-hidden="true" />
        </button>

        {termsOpen && (
          <div className="p-fund-detail-more">
            <dl className="p-fund-detail-rows">
              <div>
                <dt>{t('最低持有期与通知期')}</dt>
                <dd>
                  {`${fundMonthsLabel(fund.minHoldMonths, t, t('无锁定'))} · ${dealing.redemptionNoticeDays ? t('{} 天').replace('{}', dealing.redemptionNoticeDays) : t('详见基金文件')}`}
                </dd>
              </div>
            </dl>

            {/* 风险全文收在折叠里：一览区是条款清单，风险披露是另一职责，但合规上不能没有 */}
            <ul className="p-fund-detail-risks">
              {KEY_RISKS.map(k => <li key={k}>{t(k)}</li>)}
            </ul>
          </div>
        )}

        <button
          type="button"
          className="p-fund-detail-toggle"
          aria-expanded={termsOpen}
          onClick={() => setTermsOpen(v => !v)}
        >
          <span>{termsOpen ? t('收起') : t('风险披露与细则')}</span>
          <ChevronDown size={16} className={termsOpen ? 'is-open' : ''} />
        </button>
      </div>

      {/* 基金档案与文件（2026-10-28 三轮）：常显只留管理人 + 基金文件；
          托管人/行政管理人/审计师已提级进「关键条款一览」（2026-11-13），此处只剩平台条款与法律文件。
          托管/审计是尽调信息，机构客户会看，首屏不需要——富途也把这类内容收在「简况」页签里。 */}
      <div className="card p-fund-detail-card">
        <div className="p-fund-detail-cardhead">
          <h2>{t('基金档案与文件')}</h2>
        </div>

        <dl className="p-fund-detail-rows">
          {/* 管理人已提级进「关键条款一览」（2026-11-13），此处不再重复——同一事实两处落地 */}
          {/* 成立时间与规模是尽调信息，此前只存在于后台表单、APP 从不渲染——
              「后台能填、前台看不到」等于白填（2026-10-28 补齐） */}
          {fund.inceptionDate && <div><dt>{t('成立时间')}</dt><dd>{fund.inceptionDate}</dd></div>}
          {fund.fundSizeYi > 0 && <div><dt>{t('基金规模')}</dt><dd>{formatFundSize(fund.fundSizeYi, lang)}</dd></div>}
        </dl>

        {!isSelf && fund.managerNote && (
          <p className="p-fund-detail-disclosure">{t(fund.managerNote)}</p>
        )}

        <div className="p-fund-detail-group">{t('基金文件')}</div>
        <dl className="p-fund-detail-rows">
          {/* 文件更新日期（2026-11-13 布线）：有文件才显示——没有文件却有日期＝自相矛盾。
              2026-12-14：文件不再跳外部浏览器，统一走 App 内受控阅读页（#doc/<assetId>），
              未 PI 时阅读页内锁；没有投放文件仍显示「联系客户经理获取」。 */}
          {fundDocs.length === 0 ? null : fundDocs.some(d => getFundDocAsset(fund.id, d.type, d.assetId)) ? fundDocs.map(d => {
            const asset = getFundDocAsset(fund.id, d.type, d.assetId);
            return (
              <div key={d.type}>
                <dt>{t(d.name)}</dt>
                <dd className={asset ? '' : 'is-empty'}>
                  {asset && (
                    <span className="p-fund-detail-doc-date">{t('更新 {}').replace('{}', asset.updatedAt)}</span>
                  )}
                  {asset
                    ? (
                      <a
                        href={`#doc/${asset.id}`}
                        onClick={e => { e.preventDefault(); navigate(`#doc/${asset.id}`); }}
                      >
                        {t('查看')}
                      </a>
                    )
                    : t('联系客户经理获取')}
                </dd>
              </div>
            );
          }) : (
            // 全部无链接时收成一行：逐行「联系客户经理获取」是纯重复
            <div>
              <dt>{fundDocs.map(d => t(d.name)).join(' · ')}</dt>
              <dd className="is-empty">{t('联系客户经理获取')}</dd>
            </div>
          )}
        </dl>

        {archiveOpen && (
          <>
            <p className="p-fund-detail-note">{t('平台法务文本，非本基金发售文件')}</p>
            {(fund.documents || []).map(d => (
              <button key={d.type} className="p-fund-detail-doc" onClick={() => openLegal(d.type)}>
                <FileText size={16} />
                <span>{t(d.name)}</span>
                <ChevronRight size={16} />
              </button>
            ))}
          </>
        )}
        <button
          type="button"
          className="p-fund-detail-toggle"
          aria-expanded={archiveOpen}
          onClick={() => setArchiveOpen(v => !v)}
        >
          <span>{archiveOpen ? t('收起') : t('平台条款与法律文件')}</span>
          <ChevronDown size={16} className={archiveOpen ? 'is-open' : ''} />
        </button>

      </div>

      {/* 合规声明：整句一个 i18n key；文本口径记录在 docs/decisions/文案与口径待确认清单-2026-12-06.md（C-06） */}
      <p className="p-fund-detail-disclaimer">{t('本基金并非香港证监会认可基金，仅向专业投资者提供；本页资料仅供参考，不构成任何要约、招揽或投资建议。过往业绩不代表将来表现。收益率仅供参考，实际以正式结单为准。')}</p>

      {legalDoc && <AgreementModal agreementId={legalDoc} onClose={() => setLegalDoc(null)} />}

      {/* 底部操作条：一切只允许一个主操作。
          申购可用 → 申购为主、赎回为次；否则可赎 → 赎回为主；
          否则已结束 → 不可点；否则 → PI 引导（文案区分「审核中」与「未认证」）。
          锁定期内持仓（2026-11-02）：赎回入口不隐藏而是置灰——动作区少一个按钮又无解释，
          用户会以为入口丢了（标注：锁定期持仓点进来只有申购）；解锁日期在持仓行里。 */}
      <div className="bottom-action-bar p-fund-detail-cta">
        {holding && !canRedeem && !closed && (
          <button className="btn btn-outline" disabled>{t('锁定期内不可赎回')}</button>
        )}
        {canSubscribe && canRedeem && (
          <button className="btn btn-outline" onClick={() => navigate(`#fund-redeem/${holding.id}/funds`)}>
            {t('赎回')}
          </button>
        )}
        {canSubscribe && (
          <button className="btn btn-primary" onClick={() => navigate(`#fund-subscribe/${fund.id}`)}>
            {t('申购')}
          </button>
        )}
        {!canSubscribe && canRedeem && (
          <button className="btn btn-primary" onClick={() => navigate(`#fund-redeem/${holding.id}/funds`)}>
            {t('赎回')}
          </button>
        )}
        {!canSubscribe && !canRedeem && !closed && (
          <button className="btn btn-outline" onClick={() => navigate('#kyc-pi')}>
            {pi === PI_STATUS.PENDING_REVIEW ? t('PI 审核中') : t('完成 PI 认证')}
          </button>
        )}
        {closed && !canRedeem && (
          <button className="btn btn-outline" disabled>
            {holding ? t('锁定期内不可赎回') : t('已结束')}
          </button>
        )}
      </div>
    </div>
  );
}
