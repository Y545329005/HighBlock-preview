import { useState } from 'react';
import { ArrowLeft, Download } from 'lucide-react';
import DocViewport from '../components/DocViewport';
import {
  CIES_DOC_STATUS, ciesDocRequests, ciesDocTypeOf, currentUser,
  formatExactAmount, getCiesAssetStatement, getCiesTradeRows, getCiesCashFlowRows,
  platformBrand,
} from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

/* ─────────────────────────────────────────────────────────────
   CIES 证明文件（2026-12-15）
   平台不开设指定账户——单据只证明「本平台持有的资产与交易」：
   平台资产证明 / 交易记录 / 资金流水，按抬头与语种出具，A4 纸面可下载。
   ───────────────────────────────────────────────────────────── */

const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

// 旧申请单只存了 periodLabel（「2026-11-01 至 2026-12-09」），新申请单另存起止日
const periodOf = (r) => {
  if (r.periodFrom && r.periodTo) return [r.periodFrom, r.periodTo];
  const m = String(r.periodLabel || '').match(/\d{4}-\d{2}-\d{2}/g);
  return m && m.length >= 2 ? [m[0], m[1]] : null;
};

const FLOW_LABEL = {
  deposit: '入金',
  withdraw: '出金',
  subscription: '认购',
  exit: '退出',
  exchange: '兑换',
};

const KIND_LABEL = {
  cash: '现金',
  fund: '基金',
  project: '项目',
};

export default function CiesDoc({ id, navigate, goBack }) {
  const { t } = useLang();
  const [note, setNote] = useState('');

  const rec = (ciesDocRequests || []).find((r) => r.id === id);
  const type = rec ? ciesDocTypeOf(rec.type) : null;
  const userId = currentUser?.id || 'u1';
  const openable = Boolean(rec)
    && (rec.status === CIES_DOC_STATUS.ISSUED || rec.status === CIES_DOC_STATUS.SENT);

  const back = () => goBack('#cies');

  const handleDownload = () => {
    if (typeof window === 'undefined') return;
    if (window.parent !== window) {
      setNote(t('请在独立浏览器中打开后下载'));
      return;
    }
    setNote('');
    window.print();
  };

  if (!openable) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={back}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('证明文件')}
              </h1>
            </div>
          </div>
          <p className="hb-meta-line">
            {rec ? t('该文件尚未签发或已作废。') : t('文件不存在或不可查看。')}
          </p>
          <button type="button" className="hb-btn hb-btn--action" onClick={() => navigate('#cies')}>
            {t('返回')}
          </button>
        </div>
      </div>
    );
  }

  const period = periodOf(rec);
  const assetStmt = rec.type === 'statement'
    ? getCiesAssetStatement(userId, rec.basisDate || today())
    : null;
  const tradeRows = rec.type === 'contract_note' && period
    ? getCiesTradeRows(userId, period[0], period[1])
    : [];
  const flowRows = rec.type === 'cash_flow' && period
    ? getCiesCashFlowRows(userId, period[0], period[1])
    : [];

  return (
    <div className="hb-app cies-docpage">
      <div className="hb-page doc-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={back}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('证明文件')}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{rec.docNo}</span>
          </div>
        </div>

        <div className="hb-body">
          <DocViewport>
            <article className="doc-sheet">
              <header className="doc-head">
                <div>
                  <div className="doc-brand">{platformBrand.nameZh}</div>
                  <div className="doc-title">{t(type?.label || rec.type)}</div>
                </div>
                <div className="doc-meta">
                  <span>{t('编号')} {rec.docNo || '—'}</span>
                  <span>{rec.issuedAt || rec.createdAt}</span>
                </div>
              </header>

              <div className="doc-client">
                <div><span>{t('客户名称')}</span><b>{t(currentUser.name)}</b></div>
                <div><span>{t('客户 UID')}</span><b>{String(currentUser.id).toUpperCase()}</b></div>
              </div>

              <div className="doc-table-wrap">
                <table className="doc-table doc-table-kv">
                  <tbody>
                    <tr><th>{t('抬头')}</th><td>{t(rec.recipient)}</td></tr>
                    <tr><th>{t('期间')}</th><td>{rec.periodLabel}</td></tr>
                    <tr><th>{t('签发日期')}</th><td>{rec.issuedAt || '—'}</td></tr>
                  </tbody>
                </table>
              </div>

              {rec.type === 'statement' ? (
                <>
                  <div className="doc-table-wrap">
                    <table className="doc-table">
                      <thead>
                        <tr>
                          <th>{t('类别')}</th>
                          <th>{t('资产')}</th>
                          <th>{t('估值日')}</th>
                          <th className="num">{t('金额')} (HKD)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {assetStmt.rows.map((r, i) => (
                          <tr key={`${r.kind}-${r.name}-${i}`}>
                            <td>{t(KIND_LABEL[r.kind] || r.kind)}</td>
                            <td>{r.kind === 'cash' ? r.name : t(r.name)}</td>
                            <td>{r.valueDate}</td>
                            <td className="num">{formatExactAmount(r.valueHKD, 'HKD')}</td>
                          </tr>
                        ))}
                        <tr className="doc-total">
                          <td colSpan={3}>{t('合计')}</td>
                          <td className="num">{formatExactAmount(assetStmt.totalHKD, 'HKD')}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <p className="doc-decl">
                    {t('现金与基金按基准日回算；项目持仓按最近一次估值，估值日见各行。')}
                  </p>
                </>
              ) : rec.type === 'contract_note' ? (
                tradeRows.length === 0 ? (
                  <p className="doc-decl">{t('本期间无成交记录。')}</p>
                ) : (
                  <div className="doc-table-wrap">
                    <table className="doc-table">
                      <thead>
                        <tr>
                          <th>{t('日期')}</th>
                          <th>{t('类别')}</th>
                          <th>{t('说明')}</th>
                          <th className="num">{t('金额')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tradeRows.map((r) => (
                          <tr key={r.id}>
                            <td>{r.date}</td>
                            <td>{t(r.label)}</td>
                            <td>{r.detail}</td>
                            <td className="num">{r.currency} {formatExactAmount(r.amount, r.currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : flowRows.length === 0 ? (
                <p className="doc-decl">{t('本期间无资金流水记录。')}</p>
              ) : (
                <div className="doc-table-wrap">
                  <table className="doc-table">
                    <thead>
                      <tr>
                        <th>{t('日期')}</th>
                        <th>{t('说明')}</th>
                        <th className="num">{t('金额')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {flowRows.map((r) => (
                        <tr key={r.id}>
                          <td>{r.date}</td>
                          <td>{t(FLOW_LABEL[r.type] || r.type)}</td>
                          <td className="num">{r.currency} {formatExactAmount(r.amount, r.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="doc-legal">
                {t('本文件仅证明本平台持有的资产与交易，不构成投资建议，亦不代表对 CIES 资格的判断。')}
              </p>

              <footer className="doc-foot">
                <span>
                  {platformBrand.nameFullZh} · <span className="doc-nowrap">{t(platformBrand.licenseType)}</span> · {t('中央编号')} {platformBrand.licenseNo}
                </span>
              </footer>
            </article>
          </DocViewport>
          {note ? <p className="hb-meta-line">{note}</p> : null}
        </div>

        <div className="hb-dactbar">
          <button type="button" className="hb-dact hb-dact--primary" onClick={handleDownload}>
            <Download size={16} aria-hidden="true" />
            <span>{t('下载')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
