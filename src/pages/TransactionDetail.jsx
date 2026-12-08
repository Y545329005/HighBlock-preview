import { ArrowLeft } from 'lucide-react';
import { transactions, walletAccountOf, formatExactAmount } from '../mock/data';
import { useLang } from '../i18n';
import { HbPill } from '../ui/components';

import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 资金流水详情（2026-12-08 按新基座重排）：无申请单的历史导入流水 / 委托划入 / 换汇到账的只读凭证。
// 与 #fund-request/:id 的分工不变：那边是「申请单」全生命周期（状态、凭证、补传、撤单），
// 这边是「已记账」的纯只读事实。新流程的换汇到账带 reqId，会走申请详情。
export default function TransactionDetail({ id, goBack }) {
  const { t } = useLang();
  const tx = transactions.find(x => x.id === id);

  // 换汇流水（2026-12-08）：只兜底「没有 reqId 的历史换汇流水」——
  // 有 reqId 的走 #fund-request 的换汇申请详情，那边才有实际成交汇率与银行参考号。
  const isExchange = tx?.type === 'exchange';
  // 委托账户划入（2026-11-16）：平台内部记账流水，无对方银行账户，纯只读凭证
  const isMandate = tx?.type === 'mandate_transfer_in';
  if (!tx || (tx.type !== 'deposit' && tx.type !== 'withdraw' && !isMandate && !isExchange)) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-sticky">
            <div className="hb-detailbar">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#transactions')}><ArrowLeft size={20} /></button>
              <h1 className="hb-detailbar-title">{t('交易详情')}</h1>
            </div>
          </div>
          <div className="hb-body">
            <p className="hb-p">{t('未找到该交易记录')}</p>
          </div>
        </div>
      </div>
    );
  }

  const isDeposit = tx.type === 'deposit';
  const symbol = walletAccountOf(tx.currency)?.symbol || '';
  // 换汇流水记的是到账腿（买入币种）；委托划入在流水侧按入账方向展示（与资金明细同口径）
  const positive = isDeposit || isMandate || isExchange;
  const heroLabel = isDeposit ? '入账金额' : isExchange ? '到账金额' : isMandate ? '金额' : '提现金额';

  const rows = [
    { label: '交易类型', value: t(isExchange ? '换汇' : isMandate ? '委托账户划入' : isDeposit ? '充值' : '提现') },
  ];
  // 换汇的 method 存的是币种对（USD→HKD），不是渠道——标签跟着数据改，别把币种对读成一家银行
  if (isExchange && tx.method) rows.push({ label: '币种对', value: String(tx.method).replace('→', ' → ') });
  rows.push({ label: '币种', value: tx.currency });
  // 账户行（2026-11-02 字段对齐）：历史导入流水补 bank/cardNo 后与申请单页公共字段对齐；充值=付款账户、提现=收款账户
  if (tx.bank || tx.cardNo) {
    rows.push({ label: t(tx.type === 'deposit' ? '付款账户' : '收款账户'), value: `${tx.bank || ''} ${tx.cardNo || ''}`.trim() });
  }
  if (tx.method && !isExchange) rows.push({ label: '渠道', value: tx.method });
  if (tx.orderNo) rows.push({ label: '订单号', value: tx.orderNo, code: true });
  if (tx.reference) rows.push({ label: '参考号', value: tx.reference, code: true });
  rows.push({ label: '记账时间', value: tx.createdAt });

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar">
            <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#transactions')}><ArrowLeft size={20} /></button>
            <h1 className="hb-detailbar-title">{t('交易详情')}</h1>
            <div className="hb-pills"><HbPill tone="ok">{t('已完成')}</HbPill></div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-svc-sum" style={{ marginTop: 0 }}>
            <div className="hb-svc-sum-k">{t(heroLabel)}</div>
            <div className="hb-svc-sum-v">{positive ? '+' : '-'}{symbol}{formatExactAmount(tx.amount)}</div>
          </div>

          <div className="hb-req-facts">
            {rows.map(row => (
              <div className="hb-kv" key={row.label}>
                <span>{t(row.label)}</span>
                <b className={row.code ? 'hb-req-code' : ''}>{row.value}</b>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
