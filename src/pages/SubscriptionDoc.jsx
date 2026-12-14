import { ArrowLeft, Download } from 'lucide-react';
import DocViewport from '../components/DocViewport';
import {
  getProjectOrderById,
  getProjectOffering,
  getLiveProjectById,
  projectTitle,
  platformBrand,
  currentUser,
  formatExactAmount,
} from '../mock/data';
import { useLang } from '../i18n';

// 项目认购单据（2026-12-05）
//
// 一张单据按订单状态呈现三种形态：申请回执（待确权）/ 份额确认单（已确权）/
// 退款或撤销回单（终态）。共用同一套 A4 版式，只换标题、字段与声明——
// 重画三套纸面会让同一笔认购在不同阶段长得像三件事。
// 单据是规格不是屏幕：手机用 DocViewport 查看态，不重排。
const TITLE_MAP = {
  pending_confirm: '认购申请回执',
  confirmed: '份额确认单',
  refunded: '退款回单',
  cancelled: '认购撤销回单',
};
const STATUS_MAP = {
  pending_confirm: '待定价确权',
  confirmed: '已确权',
  refunded: '未获配 · 已退款',
  cancelled: '已撤销',
};
const DECL_MAP = {
  pending_confirm: '本回执确认平台已收到认购申请并冻结相应额度，不构成份额确认。',
  confirmed: '本单确认认购份额已计入持仓；份额数量以管理人或登记机构的最终确认为准。',
  refunded: '本单证明本次认购未获配，冻结额度已全额退回可用余额。',
  cancelled: '本单证明本次认购已由客户撤销，冻结额度已解冻。',
};

export default function SubscriptionDoc({ id, goBack }) {
  const { t } = useLang();
  const order = getProjectOrderById(id);
  // 返回上一页（2026-12-06 统一口径）：从财富条来就回财富，从认购进度来就回进度；
  // 深链直入/刷新时 fallback 到财富页。
  const back = () => goBack('#invest');

  if (!order) {
    return (
      <div className="page doc-page">
        <div className="subpage-sticky">
          <div className="page-header">
            <button className="back-btn" onClick={back} aria-label={t('返回')}><ArrowLeft size={20} /></button>
            <h1>{t('认购单据')}</h1>
          </div>
        </div>
        <div className="card"><p className="text-muted">{t('单据不存在')}</p></div>
      </div>
    );
  }

  const project = getLiveProjectById(order.projectId);
  const projectName = project ? projectTitle(project, 'zh-HK') : order.projectId;
  const offering = getProjectOffering(order.projectId);
  const title = TITLE_MAP[order.status] || TITLE_MAP.pending_confirm;
  // 单据内统一 ISO 代码（2026-12-14 · 交付规范 §8.4 / 单据字段六纪律第 4 条）：
  // 屏卡片用 HK$ / US$ / CN¥，纸面用 HKD / USD / CNY——同一张纸不用两种写法。
  const cur = order.currency === 'USD' ? 'USD' : order.currency === 'CNY' ? 'CNY' : 'HKD';
  const shares = order.status === 'confirmed' ? (Number(order.amount) / (order.nav || 1)) : null;
  const fields = [
    { label: '项目', value: projectName },
    { label: '认购金额', value: `${cur} ${formatExactAmount(order.amount, cur)}` },
    { label: '份额类别', value: t(offering?.shareClass || 'SPV 份额') },
    { label: '扣款账户', value: order.currency === 'USD' ? t('美元账户') : t('港币账户') },
    { label: '签署时间', value: order.signedAt || '' },
    { label: '当前状态', value: t(STATUS_MAP[order.status] || STATUS_MAP.pending_confirm) },
    { label: '协议版本', value: order.agreementVersion || 'v1.0' },
    ...(order.status === 'confirmed' ? [
      { label: '确权时间', value: order.confirmedAt || '' },
      { label: '确认份额', value: shares != null ? shares.toFixed(2) : '' },
      { label: '成本净值', value: String(order.nav || 1) },
    ] : []),
    ...(order.status === 'refunded' ? [{ label: '退款时间', value: order.refundedAt || '' }] : []),
    ...(order.status === 'cancelled' ? [{ label: '撤销时间', value: order.cancelledAt || '' }] : []),
  ];

  return (
    <div className="page doc-page">
      <div className="subpage-sticky">
        <div className="page-header">
          <button className="back-btn" onClick={back} aria-label={t('返回')}><ArrowLeft size={20} /></button>
          <h1>{t(title)}</h1>
        </div>
      </div>

      <DocViewport>
        <article className="doc-sheet">
          <header className="doc-head">
            <div>
              <div className="doc-brand">{platformBrand.nameZh}</div>
              <div className="doc-title">{t(title)}</div>
            </div>
            <div className="doc-meta">
              <span>{t('单据编号')} {order.id}</span>
              <span>{t('列印日期')} {String(order.signedAt || '').slice(0, 10)}</span>
            </div>
          </header>

          <div className="doc-client">
            <div><span>{t('客户名称')}</span><b>{currentUser.name}</b></div>
            <div><span>{t('客户 UID')}</span><b>{String(currentUser.id).toUpperCase()}</b></div>
          </div>

          <p className="doc-decl">{t(DECL_MAP[order.status] || DECL_MAP.pending_confirm)}</p>

          <div className="doc-amount">
            <span>{t('认购金额')}</span>
            <b>{cur} {formatExactAmount(order.amount, cur)}</b>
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

          {order.signature ? (
            <>
              <div className="doc-subtitle">{t('签署留痕')}</div>
              <img className="doc-sign" src={order.signature} alt={t('手写签名')} />
            </>
          ) : null}

          <p className="doc-legal">
            {t('本单据由系统根据认购订单生成，不构成投资建议；份额与资金状态以管理人或托管方的最终确认为准。')}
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
      </div>
    </div>
  );
}
