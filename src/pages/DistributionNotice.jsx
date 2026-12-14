import { ArrowLeft, Download, Wallet } from 'lucide-react';
import DocViewport from '../components/DocViewport';
import {
  getProjectDividends, formatExactAmount, formatShares, currentUser, platformBrand,
} from '../mock/data';
import { useLang } from '../i18n';

// 分配通知单（2026-12-05）
//
// 分红此前只在持仓详情的时间线里出现一行「分了多少」，没有单据：
// 用户看不到份额 × 每份多少、登记日与发放日的区别、钱进了哪个账户。
// 这一页把它做成与认购回执同一套纸面，信息完整才敢叫「通知单」。
const pad = (n) => String(n).padStart(2, '0');
function shift(dateStr, days) {
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function DistributionNotice({ id, navigate, goBack }) {
  const { t } = useLang();
  const rec = getProjectDividends().find((r) => r.id === id);
  // 专属服务页已下线（2026-12-05）：返回落在该笔分红对应的持仓，深链兜底财富页。
  const backTo = rec && rec.projectId ? `#holding/${rec.projectId}` : '#invest';

  if (!rec) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack(backTo)}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('分配通知单')}
              </h1>
            </div>
          </div>
          <div className="hb-body">
            <p className="hb-meta-line">{t('未找到这笔分配记录。')}</p>
          </div>
        </div>
      </div>
    );
  }

  const paid = rec.status === 'paid';
  const payDate = String(rec.payDate).slice(0, 10);
  const recordDate = shift(payDate, -7);
  const fields = [
    { label: '分配项目', value: t(rec.projectName) },
    { label: '分配类型', value: t('项目分红') },
    { label: '持有份额', value: formatShares(rec.shares) },
    { label: '每份额分红', value: `HKD ${formatExactAmount(rec.perShare, 'HKD')}` },
    { label: '登记日', value: recordDate },
    { label: '发放日', value: payDate },
    { label: '发放状态', value: paid ? t('已发放') : t('待发放') },
    { label: '到账账户', value: t('港币账户') },
  ];

  return (
    <div className="page doc-page">
      <div className="subpage-sticky">
        <div className="page-header">
          <button className="back-btn" onClick={() => goBack(backTo)} aria-label={t('返回')}>
            <ArrowLeft size={20} />
          </button>
          <h1>{t('分配通知单')}</h1>
        </div>
      </div>
      <DocViewport>
        <article className="doc-sheet">
          <header className="doc-head">
            <div>
              <div className="doc-brand">{platformBrand.nameZh}</div>
              <div className="doc-title">{t('分配通知单')}</div>
            </div>
            <div className="doc-meta">
              <span>{t('单据编号')} DV-{rec.id}</span>
              <span>{t('列印日期')} {new Date().toISOString().slice(0, 10)}</span>
            </div>
          </header>
          <div className="doc-client">
            <div><span>{t('客户名称')}</span><b>{currentUser.name}</b></div>
            <div><span>{t('客户 UID')}</span><b>{String(currentUser.id).toUpperCase()}</b></div>
          </div>
          <p className="doc-decl">
            {paid
              ? t('本单确认该笔项目分红已发放至您的港币账户，到账金额以银行实际入账为准。')
              : t('本单为分红发放预告，金额与日期以管理人最终确认为准。')}
          </p>
          <div className="doc-amount">
            <span>{t('分配总额')}</span>
            <b>HKD {formatExactAmount(rec.amount, 'HKD')}</b>
          </div>
          <div className="doc-table-wrap">
            <table className="doc-table doc-table-kv">
              <tbody>
                {fields.filter((f) => f.value).map((f) => (
                  <tr key={f.label}>
                    <th>{t(f.label)}</th>
                    <td>{f.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="doc-legal">
            {t('分红来自项目层面的分配，不由本平台保证；本单不构成投资建议或收益承诺。')}
          </p>
          <footer className="doc-foot">
            <span>
              {platformBrand.nameFullZh} · <span className="doc-nowrap">{t(platformBrand.licenseType)}</span> · {t('中央编号')} {platformBrand.licenseNo}
            </span>
          </footer>
        </article>
      </DocViewport>
      <div className="bottom-action-bar doc-actions">
        <button className="btn btn-primary" onClick={() => window.print()}>
          <Download size={16} /> {t('下载')}
        </button>
        <button className="btn" onClick={() => navigate(backTo)}>
          <Wallet size={16} /> {t('查看持仓详情')}
        </button>
      </div>
    </div>
  );
}
