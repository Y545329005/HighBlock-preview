import { ArrowLeft } from 'lucide-react';
import {
  conversionOrdersOf, CONVERSION_STATUS, formatExactAmount,
} from '../mock/data';
import { fmtCrypto } from '../components/CryptoBits';
import { useLang } from '../i18n';
import { HbButton, HbEmpty, HbPill } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 转换详情（2026-12-14）：记录行的落点。只读事实页——两侧金额 + 扣费明细 + 收款方式 + 状态。
// 数币兑换是独立业务：不并入资金明细单据，也不出银行回单（法币腿进平台钱包，凭证就是这张单）。
const statusMeta = (status, t) => {
  switch (status) {
    case CONVERSION_STATUS.PROCESSING:
      return { label: t('执行中'), tone: 'warn' };
    case CONVERSION_STATUS.COMPLETED:
      return { label: t('已完成'), tone: 'ok' };
    case CONVERSION_STATUS.REJECTED:
      return { label: t('未通过'), tone: 'plain' };
    default:
      return { label: t('待复核'), tone: 'gold' };
  }
};

export default function ConvertDetail({ id, goBack }) {
  const { t } = useLang();
  const order = conversionOrdersOf().find((o) => o.id === id);

  if (!order) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-sticky">
            <div className="hb-detailbar">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#transactions/convert')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-detailbar-title">{t('转换详情')}</h1>
            </div>
          </div>
          <div className="hb-body">
            <HbEmpty title={t('未找到该转换记录')}>
              <HbButton onClick={() => goBack('#transactions/convert')}>{t('返回转换记录')}</HbButton>
            </HbEmpty>
          </div>
        </div>
      </div>
    );
  }

  const cryptoIn = order.direction === 'crypto_to_fiat';
  const meta = statusMeta(order.status, t);
  const feeText = cryptoIn
    ? `${formatExactAmount(order.feeAmount, order.fiat)} ${order.fiat}`
    : `${fmtCrypto(order.feeAmount)} ${order.asset}`;
  const sellText = cryptoIn
    ? `${fmtCrypto(order.amount)} ${order.asset}`
    : `${formatExactAmount(order.amount, order.fiat)} ${order.fiat}`;
  const buyText = cryptoIn
    ? `${formatExactAmount(order.receive, order.fiat)} ${order.fiat}`
    : `${fmtCrypto(order.receive)} ${order.asset}`;
  const done = order.status === CONVERSION_STATUS.COMPLETED;

  const rows = [
    { label: t('方向'), value: cryptoIn ? t('数币兑法币') : t('法币兑数币') },
    { label: t('参考汇率'), value: `1 ${order.asset} = ${order.rate} ${order.fiat}` },
    { label: t('有效汇率'), value: `1 ${order.asset} = ${Number(order.effectiveRate).toFixed(4)} ${order.fiat}` },
    { label: t('点差'), value: `${order.spreadPct}%` },
    { label: t('转换手续费'), value: feeText },
    { label: t('网络费'), value: `${order.networkFee} ${order.asset}` },
    {
      label: t('收款方式'),
      value: cryptoIn
        ? `${t('平台法币钱包')} · ${order.fiat}`
        : (order.addressLabel || order.addressText || '—'),
    },
    { label: t('业务编号'), value: order.businessNo, code: true },
    { label: t('申请时间'), value: order.createdAt },
  ];
  if (done) rows.push({ label: t('完成时间'), value: order.updatedAt });
  if (order.status === CONVERSION_STATUS.REJECTED) {
    rows.push({ label: t('驳回原因'), value: order.rejectReason || '—', danger: true });
  }

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar">
            <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#transactions/convert')}>
              <ArrowLeft size={20} />
            </button>
            <h1 className="hb-detailbar-title">{t('转换详情')}</h1>
            <div className="hb-pills"><HbPill tone={meta.tone}>{meta.label}</HbPill></div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-svc-sum" style={{ marginTop: 0 }}>
            <div className="hb-svc-sum-k">{t('卖出')}</div>
            <div className="hb-svc-sum-v">{sellText}</div>
            <div className="hb-svc-sum-s">{done ? t('到账') : t('预计到账')} {buyText}</div>
          </div>

          <div className="hb-req-facts">
            {rows.map((row) => (
              <div className="hb-kv" key={row.label}>
                <span>{row.label}</span>
                <b className={row.danger ? 'hb-req-danger' : row.code ? 'hb-req-code' : ''}>{row.value}</b>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
