import { useMemo } from 'react';
import { ArrowLeft, ArrowLeftRight, ArrowRight } from 'lucide-react';
import {
  conversionOrdersOf, CONVERSION_STATUS, formatMoney,
} from '../mock/data';
import { fmtCrypto } from '../components/CryptoBits';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

const STATUS = {
  [CONVERSION_STATUS.PENDING]: { label: '待复核', tone: 'gold' },
  [CONVERSION_STATUS.PROCESSING]: { label: '执行中', tone: 'gold' },
  [CONVERSION_STATUS.COMPLETED]: { label: '已完成', tone: 'ok' },
  [CONVERSION_STATUS.REJECTED]: { label: '未通过', tone: 'danger' },
};

const shortTime = (stamp) => String(stamp || '').slice(0, 16);

export default function ConvertRecords({ navigate, goBack }) {
  const { t } = useLang();
  const rows = useMemo(() => conversionOrdersOf(), []);

  return (
    <div className="page crypto-page hb-app">
      <div className="subpage-sticky">
        <div className="page-header">
          <button className="back-btn" onClick={() => goBack('#crypto')} aria-label={t('返回')}><ArrowLeft size={20} /></button>
          <h1>{t('转换记录')}</h1>
          <div className="page-header-actions">
            <button className="btn-icon" aria-label={t('数币兑换')} onClick={() => navigate('#convert')}>
              <ArrowLeftRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="card crypto-empty-card">
          <p>{t('暂无转换记录')}</p>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('#convert')}>{t('去兑换')}</button>
        </div>
      ) : (
        <div className="convert-record-list">
          {rows.map((r) => {
            const meta = STATUS[r.status] || STATUS[CONVERSION_STATUS.PENDING];
            const isCryptoIn = r.direction === 'crypto_to_fiat';
            return (
              <div className="card convert-record" key={r.id}>
                <div className="convert-record-head">
                  <strong>{isCryptoIn ? t('数币兑法币') : t('法币兑数币')}</strong>
                  <span className={`convert-record-status is-${meta.tone}`}>{t(meta.label)}</span>
                </div>
                <div className="convert-record-flow">
                  <span>{isCryptoIn ? `${fmtCrypto(r.amount)} ${r.asset}` : `${formatMoney(r.amount)} ${r.fiat}`}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                  <b>{isCryptoIn ? `${formatMoney(r.receive)} ${r.fiat}` : `${fmtCrypto(r.receive)} ${r.asset}`}</b>
                </div>
                <div className="convert-record-meta">
                  <span>{shortTime(r.createdAt)}</span>
                  <span>{r.businessNo}</span>
                </div>
                {r.status === CONVERSION_STATUS.REJECTED && r.rejectReason ? (
                  <div className="convert-record-reason">{t('原因')}：{r.rejectReason}</div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
