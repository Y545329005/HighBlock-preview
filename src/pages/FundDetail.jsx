import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, FileText } from 'lucide-react';
import NavChart from '../components/NavChart';
import AgreementModal from '../components/AgreementModal';
import { HbButton, HbCard, HbPill, HbRow, HbSectionHead } from '../ui/components';
import {
  funds, getPiStatusForUser, PI_STATUS, currentUser,
  fundRangeReturns, getHoldings, getHoldingRedeemInfo, formatShares, formatExactAmount,
  fundFeeRates, contentText, fundMonthsLabel, formatFundSize, logPiContentView, getFundDocAsset,
  platformBrand,
} from '../mock/data';
import { useLang } from '../i18n';

import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';
import '../ui/bridge.css'; // AgreementModal 仍为旧件；弹层迁完后再移除

// 基金详情（2026-12-15 · 极简 P2）
//
// 依据：长桥 Whale 私募基金文档对照 + 2026-12-14 方案。
// 1) 字段只减不增：产品介绍与投资策略合并为 description；删除 manager / managerNote / parties /
//    underlyingAssets / strategy；不再展示来源标签、持仓库 pill；风险与文件保留。
// 2) 顺序：Hero → 净值走势（目标回报的对冲证据）→ 买入/卖出规则 → 费用 → 主要风险 → 文件。
// 3) 视觉回到新基座：hb-page / hb-detailbar / hb-card / hb-kv / hb-listrow / hb-bullets / hb-flow-cta。
//    分组用间距与对齐；键值对、事实格的线是规范允许的表格格线，不再使用旧 p-fund-detail-* 自绘行线。
// 4) 费率走 fundFeeRates；风险按 fund.riskPoints；赎回判定只读 lockMonths；关闭/持仓/门控逻辑不变。

const RISK_HIGH = '高风险';

const prettyReturn = (v) => String(v).replace(/(\d)-(\d)/g, '$1–$2');
const pct = (rate) => (rate == null ? '-' : `${(rate * 100).toFixed(2)}%`);
const money = (amount, currency) => `${String(currency || 'HKD').toUpperCase() === 'USD' ? 'US$' : 'HK$'} ${formatExactAmount(amount)}`;

const OPEN_FREQ = {
  'daily': '每个营业日',
  'monthly-end': '每月最后一个营业日',
  'quarterly-start': '每季度首个营业日',
  'quarterly-end': '每季度最后营业日',
  'semi-annual-start': '每半年首个营业日',
};

export default function FundDetail({ id, navigate, goBack }) {
  const { t, lang } = useLang();
  const fund = funds.find(f => f.id === id) || null;
  const pi = getPiStatusForUser(currentUser.id);
  useEffect(() => {
    if (fund && pi === PI_STATUS.APPROVED) {
      logPiContentView({ contentId: fund.id, contentName: fund.name, section: 'fund' });
    }
  }, [fund?.id, pi]);

  const holding = fund ? (getHoldings().find(h => h.fundId === fund.id) || null) : null;
  const unavailable = !fund || (fund.status !== 'open' && !holding);
  const closed = !fund || fund.status !== 'open';
  const canSubscribe = pi === PI_STATUS.APPROVED && !closed;
  const redeemInfo = holding ? getHoldingRedeemInfo(holding) : null;
  const canRedeem = !!holding && redeemInfo.redeemable > 0;
  const ranges = fundRangeReturns(fund?.navSeries);
  const series = Array.isArray(fund?.navSeries) ? fund.navSeries : [];
  const lastNav = series.length ? series[series.length - 1] : null;
  const lastNavDate = fund?.navMeta?.lastNavDate || null;
  const navYm = lastNavDate ? lastNavDate.slice(0, 7) : null;
  const navCurrency = fund?.navMeta?.currency || 'HKD';

  const [legalDoc, setLegalDoc] = useState(null);
  const [archiveOpen, setArchiveOpen] = useState(false);
  useEffect(() => { setArchiveOpen(false); }, [fund?.id]);
  const LEGAL_ID = { 'terms-of-use': 'user-agreement', 'privacy-policy': 'privacy-policy', 'risk-disclosure': 'risk-disclosure' };
  const openLegal = (type) => setLegalDoc(LEGAL_ID[type] || type);

  if (unavailable) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar">
            <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#funds')}>
              <ArrowLeft size={20} />
            </button>
            <h1 className="hb-detailbar-title">{t('基金详情')}</h1>
          </div>
          <div className="hb-fdetail-empty">
            <p className="hb-meta-line">{t('该产品暂未开放，或已下架。如需了解详情请联系客户经理。')}</p>
            <HbButton variant="outline" onClick={() => navigate('#funds')}>{t('查看其他产品')}</HbButton>
          </div>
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
  const risks = Array.isArray(fund.riskPoints)
    ? fund.riskPoints.map(r => contentText(r, lang)).filter(Boolean)
    : [];

  // 事实两列：左侧是同一类「时间条件」，右侧留给起投金额（金额长，需要完整一列）。
  const startFact = [t('起投'), money(fund.minInvestment, navCurrency)];
  const termFacts = isCash
    ? [
        [t('流动性'), 'T+0'],
        [t('赎回'), t('每日')],
      ]
    : [
        [t('锁定期'), fundMonthsLabel(fund.lockMonths, t, t('无锁定'))],
        Number(fund.termMonths) > 0
          ? [t('期限'), fundMonthsLabel(fund.termMonths, t, t('无固定期限'))]
          : [t('开放'), dealing.openFrequency ? t(OPEN_FREQ[dealing.openFrequency] || '') : t('详见基金文件')],
      ];

  const confirmText = dealing.confirmDays != null ? `T+${dealing.confirmDays}` : t('详见基金文件');
  const arriveText = fund.redemptionDays != null ? `T+${fund.redemptionDays}` : t('详见基金文件');
  const buyRows = [
    [t('认购窗口'), dealing.openFrequency ? t(OPEN_FREQ[dealing.openFrequency] || '') : t('详见基金文件')],
    ...(Number(fund.stepInvestment) > 0
      ? [[t('追加认购'), t('{} 整数倍').replace('{}', money(fund.stepInvestment, navCurrency))]]
      : []),
    [t('确认'), confirmText],
    [t('份额入账'), t('确认后计入')],
  ];
  const sellRows = [
    [t('提交申请'), Number(fund.lockMonths) > 0 ? t('锁定期后') : t('随时')],
    ...(Number(dealing.redemptionNoticeDays) > 0
      ? [[t('赎回通知'), t('{} 天').replace('{}', dealing.redemptionNoticeDays)]]
      : []),
    ...(Number(fund.minRedemption) > 0
      ? [[t('最低赎回金额'), money(fund.minRedemption, navCurrency)]]
      : []),
    [t('确认'), confirmText],
    [t('预计到账日'), arriveText],
  ];

  const docsHaveAsset = fundDocs.some(d => getFundDocAsset(fund.id, d.type, d.assetId));
  const metaParts = [
    fund.inceptionDate ? `${t('成立时间')} ${fund.inceptionDate}` : null,
    fund.fundSizeYi > 0 ? `${t('基金规模')} ${formatFundSize(fund.fundSizeYi, lang)}` : null,
  ].filter(Boolean);

  return (
    <div className="hb-app">
      <div className="hb-page hb-flow-page">
        <div className="hb-detailbar">
          <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#funds')}>
            <ArrowLeft size={20} />
          </button>
          <h1 className="hb-detailbar-title">{t(fund.name)}</h1>
          <div className="hb-pills">
            <HbPill tone={closed ? 'plain' : 'ok'}>{closed ? t('已结束') : t('可认购')}</HbPill>
          </div>
        </div>

        <div className="hb-fdetail-body">
          <HbCard className="hb-fdetail-hero">
            <div className="hb-fdetail-meta">
              <span>{t(fund.type)}</span>
              <i className="hb-fdetail-dot" aria-hidden="true" />
              <span className={fund.riskLevel === RISK_HIGH ? 'hb-fdetail-risk is-high' : 'hb-fdetail-risk'}>
                {t(fund.riskLevel)}
              </span>
            </div>
            <p className="hb-fdetail-desc">{t(fund.description)}</p>
            {isShareClass && parent && (
              <p className="hb-fdetail-submeta">
                {t('母基金')} {t(parent.name)} · {t('份额币种')} {(fund.currency || []).join(' · ')}
              </p>
            )}

            <div className="hb-fdetail-hero-row">
              <div>
                <div className="hb-fdetail-return-label">{t(fund.returnLabel)}</div>
                <div className={`hb-fdetail-return-value${prettyReturn(t(fund.returnValue)).length > 6 ? ' is-long' : ''}`}>
                  {prettyReturn(t(fund.returnValue))}
                  <sup>1</sup>
                </div>
              </div>
              <div className="hb-fdetail-nav">
                <span className="hb-fdetail-nav-label">{t('单位净值')} · {navCurrency} {t('份额')}</span>
                <span className="hb-fdetail-nav-value">{lastNav == null ? '—' : lastNav.toFixed(3)}</span>
                {navYm && <span className="hb-fdetail-nav-date">{t('截至')} {navYm}</span>}
              </div>
            </div>

            <div className="hb-fcard-facts hb-fdetail-facts">
              <span className="hb-fdetail-termgroup">
                {termFacts.map(([label, value]) => (
                  <span className="hb-fdetail-term" key={label}><i>{label}</i><b>{value}</b></span>
                ))}
              </span>
              <span className="hb-fdetail-start"><i>{startFact[0]}</i><b>{startFact[1]}</b></span>
            </div>

            <p className="hb-fdetail-fn">
              <sup>1</sup> {isCash
                ? t('预期年化非保证，实际以正式结单为准。')
                : t('目标回报非保证，实际以正式结单为准。')}
            </p>

            {holding && redeemInfo && (
              <div className="hb-fdetail-hold">
                {t('我的持仓')} <b>{formatShares(holding.shares)} {t('份')}</b>
                {' · '}
                {redeemInfo.redeemable >= holding.shares
                  ? t('全部可赎回')
                  : redeemInfo.redeemable > 0
                    ? `${t('可赎回')} ${formatShares(redeemInfo.redeemable)} ${t('份')}`
                    : redeemInfo.earliestUnlock
                      ? `${t('锁定期至')} ${redeemInfo.earliestUnlock}`
                      : t('暂无可赎回份额')}
              </div>
            )}
          </HbCard>

          <HbCard>
            <HbSectionHead title={t('净值走势')} />
            <NavChart
              navSeries={fund.navSeries}
              ranges={ranges}
              currency={fund.navMeta?.currency || 'HKD'}
              cadence={fund.navMeta?.cadence || 'weekly'}
              lastNavDate={fund.navMeta?.lastNavDate || null}
            />
          </HbCard>

          <HbCard>
            <HbSectionHead title={t('交易规则')} />
            <div className="hb-fdetail-sublabel">{t('买入规则')}</div>
            <div className="hb-fdetail-rows">
              {buyRows.map(([label, value]) => (
                <div className="hb-kv" key={label}><span>{label}</span><b>{value}</b></div>
              ))}
            </div>
            <div className="hb-fdetail-sublabel is-gap">{t('卖出规则')}</div>
            <div className="hb-fdetail-rows">
              {sellRows.map(([label, value]) => (
                <div className="hb-kv" key={label}><span>{label}</span><b>{value}</b></div>
              ))}
            </div>
          </HbCard>

          <HbCard>
            <HbSectionHead title={t('费用')} />
            <div className="hb-fdetail-rows">
              <div className="hb-kv"><span>{t('认购费')}</span><b>{pct(fees.subscribe)}</b></div>
              <div className="hb-kv"><span>{t('赎回费')}</span><b>{pct(fees.redeem)}</b></div>
              <div className="hb-kv">
                <span>{t('管理费')}</span>
                <b>{economics.managementFeePct != null ? t('{}/年').replace('{}', `${economics.managementFeePct}%`) : t('详见基金文件')}</b>
              </div>
              {!isCash && (
                <div className="hb-kv">
                  <span>{t('表现费')}</span>
                  <b>{economics.performanceFeePct == null
                    ? t('详见基金文件')
                    : Number(economics.performanceFeePct) > 0
                      ? t('{}（高水位）').replace('{}', `${economics.performanceFeePct}%`)
                      : t('无')}</b>
                </div>
              )}
            </div>
            <HbRow label={t('算一算费用与回本门槛')} chevron onClick={() => navigate('#fee-calculator')} />
          </HbCard>

          <HbCard>
            <HbSectionHead title={t('主要风险')} />
            {risks.length > 0 ? (
              <ul className="hb-bullets">
                {risks.map((r, i) => <li key={i}>{r}</li>)}
              </ul>
            ) : (
              <p className="hb-meta-line">{t('风险披露详见基金文件')}</p>
            )}
          </HbCard>

          <HbCard>
            <HbSectionHead title={t('基金档案与文件')} />
            {metaParts.length > 0 && <p className="hb-fdetail-files-meta">{metaParts.join(' · ')}</p>}
            <div className="hb-fdetail-sublabel">{t('基金文件')}</div>
            <div className="hb-fdetail-docs">
              {fundDocs.length === 0 ? null : docsHaveAsset ? fundDocs.map(d => {
                const asset = getFundDocAsset(fund.id, d.type, d.assetId);
                return asset ? (
                  <HbRow
                    key={d.type}
                    label={t(d.name)}
                    sub={t('更新 {}').replace('{}', asset.updatedAt)}
                    chevron
                    onClick={() => navigate(`#doc/${asset.id}`)}
                  />
                ) : (
                  <HbRow key={d.type} label={t(d.name)} value={t('联系客户经理获取')} />
                );
              }) : (
                <HbRow label={fundDocs.map(d => t(d.name)).join(' · ')} value={t('联系客户经理获取')} />
              )}
            </div>

            <button
              type="button"
              className="hb-listrow hb-fdetail-legal-toggle"
              aria-expanded={archiveOpen}
              onClick={() => setArchiveOpen(v => !v)}
            >
              <span className="hb-listrow-label">{t('平台条款与法律文件')}</span>
              <span className="hb-listrow-chevron" aria-hidden="true">
                <ChevronDown size={16} className={archiveOpen ? 'hb-fdetail-chev is-open' : 'hb-fdetail-chev'} />
              </span>
            </button>
            {archiveOpen && (
              <>
                <p className="hb-meta-line">{t('平台法务文本，非本基金发售文件')}</p>
                {(fund.documents || []).map(d => (
                  <HbRow
                    key={d.type}
                    icon={<FileText size={16} />}
                    label={t(d.name)}
                    chevron
                    onClick={() => openLegal(d.type)}
                  />
                ))}
              </>
            )}
          </HbCard>

          <p className="hb-disclaimer">
            {t('本基金由 {} 发行及管理。').replace('{}', platformBrand.nameFullZh)}
            {lang === 'en' ? ' ' : ''}
            {t('本基金并非香港证监会认可基金，仅向专业投资者提供；本页资料仅供参考，不构成任何要约、招揽或投资建议。过往业绩不代表将来表现。收益率仅供参考，实际以正式结单为准。')}
          </p>
        </div>
      </div>

      {legalDoc && <AgreementModal agreementId={legalDoc} onClose={() => setLegalDoc(null)} />}

      <div className="hb-flow-cta">
        <div className="hb-btnrow">
          {holding && !canRedeem && !closed && (
            <HbButton variant="outline" disabled>{t('锁定期内不可赎回')}</HbButton>
          )}
          {canSubscribe && canRedeem && (
            <HbButton variant="outline" onClick={() => navigate(`#fund-redeem/${holding.id}/funds`)}>{t('赎回')}</HbButton>
          )}
          {canSubscribe && (
            <HbButton onClick={() => navigate(`#fund-subscribe/${fund.id}`)}>{t('申购')}</HbButton>
          )}
          {!canSubscribe && canRedeem && (
            <HbButton onClick={() => navigate(`#fund-redeem/${holding.id}/funds`)}>{t('赎回')}</HbButton>
          )}
          {!canSubscribe && !canRedeem && !closed && (
            <HbButton variant="outline" onClick={() => navigate('#kyc-pi')}>
              {pi === PI_STATUS.PENDING_REVIEW ? t('PI 审核中') : t('完成 PI 认证')}
            </HbButton>
          )}
          {closed && !canRedeem && (
            <HbButton variant="outline" disabled>
              {holding ? t('锁定期内不可赎回') : t('已结束')}
            </HbButton>
          )}
        </div>
      </div>
    </div>
  );
}
