import { ArrowLeft } from 'lucide-react';
import { getTaxProfile } from '../mock/data';
import { useLang } from '../i18n';
import { HbEmpty, HbPill } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 税务状态（2026-12-05）
//
// 只读：税务居民身份、W-8BEN 有效期、CRS 申报年度。这三项是家办客群最常问的，
// 也都不需要真实申报系统——写清楚「由客户经理维护」即可，不承诺自助修改。
const W8_STATUS = { submitted: '已提交', pending: '待提交', expired: '已过期' };
const CRS_STATUS = { reported: '已申报', pending: '待申报' };

export default function TaxStatus({ goBack }) {
  const { t } = useLang();
  const p = getTaxProfile();

  return (
    <div className="hb-app">
      <div className="hb-detailbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#personal-info')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('税务状态')}</span>
      </div>

      <div className="hb-page">
        {!p ? (
          <HbEmpty title={t('暂无税务资料')} hint={t('初次开户时由客户经理收集，之后可在此查看状态')} />
        ) : (
          <>
            <div className="hb-list">
              <div className="hb-listrow">
                <span className="hb-listrow-label">{t('税务居民')}</span>
                <span className="hb-listrow-value">{p.residency}</span>
              </div>
              <div className="hb-listrow">
                <span className="hb-listrow-label">{t('纳税人编号')}</span>
                <span className="hb-listrow-value">{p.tinMasked}</span>
              </div>
            </div>

            <h2 className="hb-h2">{p.w8.form}</h2>
            <div className="hb-list">
              <div className="hb-listrow">
                <span className="hb-listrow-label">{t('状态')}</span>
                <span className="hb-listrow-value">
                  <HbPill tone={p.w8.status === 'submitted' ? 'ok' : 'plain'}>
                    {t(W8_STATUS[p.w8.status] || W8_STATUS.pending)}
                  </HbPill>
                </span>
              </div>
              <div className="hb-listrow">
                <span className="hb-listrow-label">{t('生效日')}</span>
                <span className="hb-listrow-value">{p.w8.effectiveFrom}</span>
              </div>
              <div className="hb-listrow">
                <span className="hb-listrow-label">{t('到期日')}</span>
                <span className="hb-listrow-value">{p.w8.expiresAt}</span>
              </div>
            </div>

            <h2 className="hb-h2">{t('CRS 共同申报准则')}</h2>
            <div className="hb-list">
              <div className="hb-listrow">
                <span className="hb-listrow-label">{t('申报状态')}</span>
                <span className="hb-listrow-value">
                  <HbPill tone={p.crs.status === 'reported' ? 'ok' : 'plain'}>
                    {t(CRS_STATUS[p.crs.status] || CRS_STATUS.pending)}
                  </HbPill>
                </span>
              </div>
              <div className="hb-listrow">
                <span className="hb-listrow-label">{t('申报年度')}</span>
                <span className="hb-listrow-value">{p.crs.year}</span>
              </div>
              <div className="hb-listrow">
                <span className="hb-listrow-label">{t('税务辖区')}</span>
                <span className="hb-listrow-value">{p.crs.jurisdiction}</span>
              </div>
            </div>

            <p className="hb-small" style={{ marginTop: 'var(--hb-s5)' }}>
              {t('税务资料由客户经理在开户与年度复核时维护；如需更新，请联系您的客户经理，本页不提供自助修改。')}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
