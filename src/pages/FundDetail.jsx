import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronRight, FileText } from 'lucide-react';
import NavChart from '../components/NavChart';
import AgreementModal from '../components/AgreementModal';
import {
  funds, getPiStatusForUser, PI_STATUS, currentUser,
  fundRangeReturns, getHoldings, getHoldingRedeemInfo, formatShares, formatExactAmount,
  fundFeeRates, contentText, fundMonthsLabel, formatFundSize, logPiContentView, getFundDocAsset,
} from '../mock/data';
import { useLang } from '../i18n';

import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';

// 基金详情（2026-12-14 · 按产品形态组装）
//
// 2026-11-13 的 Term Sheet 模板是为「自营 + 代销」混合货架设计的最大字段集。
// 2026-12-10 只留 5 只自营产品后，页面仍按最大集渲染：参与机构 3 行全空、
// 类型/币种/最低认购重复、f7 货基显示锁定期、份额类别看不出母基金关系。
//
// 本版按形态组装（不是三套页面）：
//   private   私募 / FOF：锁定期、起投、期限（开放式显示开放频率）
//   cash      货币市场：T+0、起投、每日赎回；不出现锁定期/期限/参与机构
//   share     份额类别：先说明母基金与份额币种，再复用母基金的策略
// 共用：净值走势、费用、文件、CTA、门控。
//
// 硬规则：
// 1) 只渲染该产品真实存在的事实。参与机构空值整组隐藏；最低赎回 0 不显示；
//    未配置 stepInvestment 不显示「追加认购」。
// 2) 费率走 fundFeeRates(fund)：基金级赎回费率可覆盖平台默认，展示与账务同源。
// 3) 风险按基金配置 fund.riskPoints（{zh,en}），不再用全局三条按产品类型套。
// 4) 文案只留事实 / 合规必需 / 动作；不写机制说明（「与母基金一致」「节点为预计时间」等）。
// 5) 最短持有期是历史遗留字段，已从模型与后台删除；赎回判定只读 lockMonths。

const RISK_HIGH = '高风险';

// 8-10% → 8–10%（区间号用 en dash，中英文都通）
const prettyReturn = (v) => String(v).replace(/(\d)-(\d)/g, '$1–$2');
// 费率：0.01 → 1.00%，0 → 0%
// 费率一律两位小数：`rate ? ... : '0%'` 会让 0% 逃出格式，同一行出现「1.00% · 0%」
const pct = (rate) => (rate == null ? '-' : `${(rate * 100).toFixed(2)}%`);
// 起投额是金额，走全站金额口径（2 位小数）；否则与申购页的「HKD 1,000,000.00」两种写法
const money = (amount, currency) => `${String(currency || 'HKD').toUpperCase() === 'USD' ? 'US$' : 'HK$'} ${formatExactAmount(amount)}`;

// 开放日枚举 → 文案（数据层存枚举，后台将来用下拉框，不填死文本）
const OPEN_FREQ = {
  'daily': '每个营业日',
  'monthly-end': '每月最后一个营业日',
  'quarterly-start': '每季度首个营业日',
  'quarterly-end': '每季度最后营业日',
  'semi-annual-start': '每半年首个营业日',
};

// 交易节点时间线：相对轴，不标绝对日期。
// 无锁定的产品写「随时」，通知期并入「提交申请」节点——不再藏进折叠条款里。
function buildTimeline(fund, dealing, t) {
  const node = (label, value) => ({ label, value: value || t('详见基金文件') });
  const confirm = dealing.confirmDays != null ? `T+${dealing.confirmDays}` : null;
  const arrive = fund.redemptionDays != null ? `T+${fund.redemptionDays}` : null;
  const exitStart = Number(fund.lockMonths) > 0 ? t('锁定期后') : t('随时');
  return [
    { cap: t('申购'), nodes: [
      node(t('窗口截止'), dealing.openFrequency ? t(OPEN_FREQ[dealing.openFrequency] || '') : null),
      node(t('确认'), confirm),
      node(t('份额入账'), t('确认后计入')),
    ] },
    { cap: t('赎回'), nodes: [
      node(t('提交申请'), exitStart),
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
  // 首屏双数字：左=目标回报/预期年化（承诺口径），右=单位净值。
  // 净值日期只到「月」——私募是周/月估值，写到「日」是假精度。
  const series = Array.isArray(fund?.navSeries) ? fund.navSeries : [];
  const lastNav = series.length ? series[series.length - 1] : null;
  const lastNavDate = fund?.navMeta?.lastNavDate || null;
  const navYm = lastNavDate ? lastNavDate.slice(0, 7) : null;
  const navCurrency = fund?.navMeta?.currency || 'HKD';

  // 基金文件直接打开全文（应用市场审核会逐份点开，这是硬要求）；
  // 文档 type 与协议 id 有一处不同名，需映射
  const [legalDoc, setLegalDoc] = useState(null);
  // 档案卡只有一个折叠：平台条款与法律文件收在展开区里，不套第二层折叠。
  const [archiveOpen, setArchiveOpen] = useState(false);
  // 换基金时收起：路由只是换参数，组件实例不重建，不清的话 f1 展开的条款会带到 f3
  useEffect(() => { setArchiveOpen(false); }, [fund?.id]);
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
          <button className="btn btn-outline btn-sm" onClick={() => navigate('#funds')}>{t('查看其他产品')}</button>
        </div>
      </div>
    );
  }

  const parent = fund.shareClassOf ? (funds.find(f => f.id === fund.shareClassOf) || null) : null;
  const isCash = fund.type === '货币市场';
  const isShareClass = !!fund.shareClassOf;
  const dealing = fund.dealing || {};
  const economics = fund.economics || {};
  const fundDocs = fund.fundDocuments || [];
  const fees = fundFeeRates(fund);

  // 份额类别：策略 / 底层 / 管理人从母基金回落；本产品自己也填了就以自己为准。
  const underlyingText = fund.underlyingAssets ? t(fund.underlyingAssets)
    : parent?.underlyingAssets ? t(parent.underlyingAssets) : '';
  const strategyText = fund.strategy ? t(fund.strategy)
    : parent?.strategy ? t(parent.strategy) : '';
  const managerText = fund.manager || parent?.manager || '';

  // 参与机构：空值整组隐藏；有真实资料才显示。份额类别可从母基金继承。
  const ownParties = fund.parties || {};
  const parties = Object.values(ownParties).some(Boolean) ? ownParties : (parent?.parties || {});
  const partyRows = [
    [t('托管人'), parties.custodian],
    [t('行政管理人'), parties.administrator],
    [t('会计核数师'), parties.auditor],
  ].filter(([, value]) => value);

  // 风险按基金配置，不再用全局三条套所有产品。
  const risks = Array.isArray(fund.riskPoints)
    ? fund.riskPoints.map(r => contentText(r, lang)).filter(Boolean)
    : [];

  // Hero 事实按形态组装：货基没有锁定期/期限；开放式基金用开放频率代替期限。
  const facts = isCash
    ? [
        [t('流动性'), 'T+0'],
        [t('起投'), money(fund.minInvestment, navCurrency)],
        [t('赎回'), t('每日')],
      ]
    : [
        [t('锁定期'), fundMonthsLabel(fund.lockMonths, t, t('无锁定'))],
        [t('起投'), money(fund.minInvestment, navCurrency)],
        Number(fund.termMonths) > 0
          ? [t('期限'), fundMonthsLabel(fund.termMonths, t, t('无固定期限'))]
          : [t('开放'), dealing.openFrequency ? t(OPEN_FREQ[dealing.openFrequency] || '') : t('详见基金文件')],
      ];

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

      {/* 结论卡：一句话标签行 → 回报/净值 → 三条与该形态相关的事实 */}
      <div className="card p-fund-detail-card">
        <div className="p-fund-detail-tags">
          <span className={`p-fund-detail-source ${fund.source}`}>{t(isSelf ? '自营' : '代销')}</span>
          <span>{t(fund.type)}</span>
          <span className={fund.riskLevel === RISK_HIGH ? 'p-fund-detail-risk is-high' : 'p-fund-detail-risk'}>
            {t(fund.riskLevel)}
          </span>
          <span className={closed ? 'p-fund-detail-state' : 'p-fund-detail-state is-open'}>
            <i className="p-fund-detail-dot" aria-hidden="true" />
            {closed ? t('已结束') : t('可认购')}
          </span>
        </div>

        <p className="p-fund-detail-desc">{t(fund.description)}</p>

        <div className="p-fund-detail-hero-row">
          <div className="p-fund-detail-target">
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
          {facts.map(([label, value]) => (
            <div key={label}><span>{label}</span><strong>{value}</strong></div>
          ))}
        </div>

        <p className="p-fund-detail-fn">
          <sup>1</sup> {isCash
            ? t('预期年化为估算，非收益保证；实际回报以正式结单为准。')
            : t('目标回报为投资目标，非收益承诺；实际收益以正式结单为准。')}
        </p>

        {/* 持仓降为一行静态事实：底栏已有赎回入口，这里再做一条可点卡片等于第二个入口。 */}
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

      {/* 产品要素：按形态组装，四组 = 产品策略 / 参与机构（有值才显示）/ 交易与窗口 / 费用 + 主要风险 */}
      <div className="card p-fund-detail-card">
        <div className="p-fund-detail-cardhead">
          <h2>{t('产品要素')}</h2>
        </div>

        {isShareClass && (
          <>
            <div className="p-fund-detail-group is-first">{t('份额说明')}</div>
            <dl className="p-fund-detail-rows">
              <div>
                <dt>{t('母基金')}</dt>
                <dd className={parent ? '' : 'is-empty'}>{parent ? t(parent.name) : t('详见基金文件')}</dd>
              </div>
              <div>
                <dt>{t('份额币种')}</dt>
                <dd>{(fund.currency || []).join(' · ')}</dd>
              </div>
            </dl>
          </>
        )}

        <div className={`p-fund-detail-group${isShareClass ? '' : ' is-first'}`}>{t('产品策略')}</div>
        <dl className="p-fund-detail-rows">
          <div>
            <dt>{isCash ? t('投资范围') : t('底层资产')}</dt>
            <dd className={underlyingText ? '' : 'is-empty'}>{underlyingText || t('详见基金文件')}</dd>
          </div>
          <div>
            <dt>{isCash ? t('收益来源') : t('投资策略')}</dt>
            <dd className={strategyText ? '' : 'is-empty'}>{strategyText || t('详见基金文件')}</dd>
          </div>
          <div>
            <dt>{t('管理人')}</dt>
            <dd className={managerText ? '' : 'is-empty'}>{managerText ? t(managerText) : t('详见基金文件')}</dd>
          </div>
        </dl>

        {partyRows.length > 0 && (
          <>
            <div className="p-fund-detail-group">{t('参与机构')}</div>
            <dl className="p-fund-detail-rows">
              {partyRows.map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{t(value)}</dd></div>
              ))}
            </dl>
          </>
        )}

        <div className="p-fund-detail-group">{t('交易与窗口')}</div>
        <dl className="p-fund-detail-rows">
          <div>
            <dt>{t('申购频率与窗口')}</dt>
            <dd className={dealing.openFrequency ? '' : 'is-empty'}>
              {dealing.openFrequency ? t(OPEN_FREQ[dealing.openFrequency] || '') : t('详见基金文件')}
            </dd>
          </div>
          {Number(fund.stepInvestment) > 0 && (
            <div>
              <dt>{t('追加认购')}</dt>
              <dd>{t('{} 整数倍').replace('{}', money(fund.stepInvestment, navCurrency))}</dd>
            </div>
          )}
          {Number(fund.minRedemption) > 0 && (
            <div>
              <dt>{t('最低赎回金额')}</dt>
              <dd>{money(fund.minRedemption, navCurrency)}</dd>
            </div>
          )}
          {Number(dealing.redemptionNoticeDays) > 0 && (
            <div>
              <dt>{t('赎回通知期')}</dt>
              <dd>{t('{} 天').replace('{}', dealing.redemptionNoticeDays)}</dd>
            </div>
          )}
        </dl>

        {/* 交易节点时间线：替代表内「确认日 / 赎回到账 / 通知期」三行，同一事实不两处落地。 */}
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
          {!dealing.instantRedeem && (
            <p className="p-fund-detail-tl-note">{t('节点为预计时间，赎回含人工处理；实际以确认单为准。')}</p>
          )}
        </div>

        <div className="p-fund-detail-group">{t('费用')}</div>
        <dl className="p-fund-detail-rows">
          <div><dt>{t('认购费')}</dt><dd>{pct(fees.subscribe)}</dd></div>
          <div><dt>{t('赎回费')}</dt><dd>{pct(fees.redeem)}</dd></div>
          <div>
            <dt>{t('管理费')}</dt>
            <dd className={economics.managementFeePct != null ? '' : 'is-empty'}>
              {economics.managementFeePct != null ? t('{}/年').replace('{}', `${economics.managementFeePct}%`) : t('详见基金文件')}
            </dd>
          </div>
          <div>
            <dt>{t('表现费')}</dt>
            <dd className={economics.performanceFeePct != null ? '' : 'is-empty'}>
              {economics.performanceFeePct == null
                ? t('详见基金文件')
                : Number(economics.performanceFeePct) > 0
                  ? t('{}（高水位）').replace('{}', `${economics.performanceFeePct}%`)
                  : t('无')}
            </dd>
          </div>
        </dl>

        {/* 投资计算器：费率在这里只列数值，回本门槛需要算——独立页承接四则运算。 */}
        <button
          type="button"
          className="btn-link"
          style={{ marginTop: 'var(--space-3)' }}
          onClick={() => navigate('#fee-calculator')}
        >
          {t('算一算费用与回本门槛')}
          <ChevronRight size={14} aria-hidden="true" />
        </button>

        <div className="p-fund-detail-group">{t('主要风险')}</div>
        {risks.length > 0 ? (
          <ul className="p-fund-detail-risks">
            {risks.map((r, i) => <li key={i}>{r}</li>)}
          </ul>
        ) : (
          <p className="p-fund-detail-note">{t('风险披露详见基金文件')}</p>
        )}
      </div>

      {/* 基金档案与文件：成立 / 规模 / 基金文件；平台法务文本收在折叠里。 */}
      <div className="card p-fund-detail-card">
        <div className="p-fund-detail-cardhead">
          <h2>{t('基金档案与文件')}</h2>
        </div>

        <dl className="p-fund-detail-rows">
          {fund.inceptionDate && <div><dt>{t('成立时间')}</dt><dd>{fund.inceptionDate}</dd></div>}
          {fund.fundSizeYi > 0 && <div><dt>{t('基金规模')}</dt><dd>{formatFundSize(fund.fundSizeYi, lang)}</dd></div>}
        </dl>

        <div className="p-fund-detail-group">{t('基金文件')}</div>
        <dl className="p-fund-detail-rows">
          {/* 文件更新日期：有文件才显示；没有投放文件仍显示「联系客户经理获取」。
              2026-12-14：文件统一走 App 内受控阅读页（#doc/<assetId>），未 PI 时阅读页内锁。 */}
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
          锁定期内持仓：赎回入口不隐藏而是置灰——动作区少一个按钮又无解释，用户会以为入口丢了。 */}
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
