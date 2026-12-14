import { useRef, useState } from 'react';
import { clickable } from '../lib';
import { ArrowLeft, Upload } from 'lucide-react';
import { depositRequests, withdrawRequests, exchangeRequests, walletAccountOf, formatExactAmount, submitDepositEvidence, getEvidencePreview, currentUser, cancelWithdrawRequest } from '../mock/data';
import { useLang } from '../i18n';
import ImageLightbox from '../components/ImageLightbox';
import { HbButton, HbPill } from '../ui/components';

import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 资金申请详情（2026-12-08 按新基座重排）：充值 / 提现 / 换汇共用一张详情页。
//
// 三段结构：详情栏（返回 + 类型标题 + 状态胶囊）→ 金额 hero → 事实行。
// 状态胶囊只承担「这单现在到哪」；金额 hero 回答「多少钱」；其余全是事实行。
// 换汇只到申请层，不出回单——平台侧没有银行成交凭证（`receiptOf` 不认 exchange）。
function findRequest(id) {
  const d = depositRequests.find(r => r.id === id);
  if (d) return { ...d, kind: 'deposit' };
  const w = withdrawRequests.find(r => r.id === id);
  if (w) return { ...w, kind: 'withdraw' };
  const e = exchangeRequests.find(r => r.id === id);
  if (e) return { ...e, kind: 'exchange' };
  return null;
}

const statusLabel = (req) => {
  if (req.status === 'requires_evidence') return '待补凭证';
  if (req.status === 'approved') {
    if (req.kind === 'deposit') return '已到账';
    if (req.kind === 'withdraw') return '已打款';
    return '已完成';
  }
  if (req.status === 'rejected') return '已拒绝';
  if (req.status === 'cancelled') return '已撤销';
  return '处理中';
};

// 状态色四槽：绿=完成、金=等待处理、橙=需要用户动手、灰=已结束
const statusTone = (req) => {
  if (req.status === 'approved') return 'ok';
  if (req.status === 'requires_evidence') return 'warn';
  if (req.status === 'rejected' || req.status === 'cancelled') return 'plain';
  return 'gold';
};

export default function FundRequestDetail({ id, goBack }) {
  const { t } = useLang();
  const [, force] = useState(0); // 补传凭证后强制重渲染（mock 数组变更不触发 React）
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false); // 出金撤单二次确认
  const fileRef = useRef(null);
  let req = findRequest(id);
  // 归属校验（2026-11-02 修复：此前任何人可凭 id 深链打开他人申请单）；无归属字段的存量数据放行
  if (req && req.userId && req.userId !== currentUser.id) req = null;

  if (!req) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-sticky">
            <div className="hb-detailbar">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#transactions')}><ArrowLeft size={20} /></button>
              <h1 className="hb-detailbar-title">{t('资金申请')}</h1>
            </div>
          </div>
          <div className="hb-body">
            <p className="hb-p">{t('未找到该资金申请')}</p>
          </div>
        </div>
      </div>
    );
  }

  const isDeposit = req.kind === 'deposit';
  const isExchange = req.kind === 'exchange';
  const symbol = walletAccountOf(req.currency)?.symbol || '';
  const title = isExchange ? '换汇申请详情' : isDeposit ? '充值申请详情' : '提现申请详情';

  // 补传凭证：选择文件 → submitDepositEvidence → 强制刷新（异常态 requires_evidence 专用）
  const handleEvidenceFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f || !isDeposit || req.status !== 'requires_evidence') return;
    const ok = submitDepositEvidence(req.id, { name: f.name, size: `${(f.size / 1024 / 1024).toFixed(1)} MB`, uploadedAt: '' });
    if (ok) force(n => n + 1);
  };

  // 金额 hero：换汇补一行成交结果（到账额只在 hero 说一次）；充值 / 提现由事实行承担通道与账户
  let heroLabel = '金额';
  let heroValue = '';
  let heroSub = '';
  if (isExchange) {
    heroLabel = '卖出金额';
    heroValue = `${req.fromCurrency} ${formatExactAmount(req.amount)}`;
    heroSub = req.status === 'approved'
      ? `${req.toCurrency} · ${t('实际到账')} ${formatExactAmount(req.actualAmount ?? req.expectedAmount)}`
      : `${req.toCurrency} · ${t('估算到账')} ${formatExactAmount(req.expectedAmount)}`;
  } else if (isDeposit) {
    heroLabel = '充值金额';
    heroValue = `+${symbol}${formatExactAmount(req.amount)}`;
  } else {
    heroLabel = '提现金额';
    heroValue = `-${symbol}${formatExactAmount(req.amount)}`;
  }

  const rows = [];
  if (isExchange) {
    rows.push({ label: '申请单号', value: req.orderNo, code: true });
    rows.push({ label: '币种对', value: `${req.fromCurrency} → ${req.toCurrency}` });
    rows.push({ label: '参考汇率', value: `1 ${req.fromCurrency} = ${req.refRate} ${req.toCurrency}` });
    if (req.status === 'approved') {
      rows.push({ label: '实际成交汇率', value: req.actualRate });
      if (req.bankRef) rows.push({ label: '银行参考号', value: req.bankRef, code: true });
    }
    rows.push({ label: '申请时间', value: req.createdAt });
    if (req.status === 'approved') rows.push({ label: '处理时间', value: `${req.handledAt}${req.handledBy ? ` · ${req.handledBy}` : ''}` });
    if (req.status === 'rejected') rows.push({ label: '拒绝原因', value: req.rejectReason || '—', danger: true });
  } else {
    rows.push({ label: '申请单号', value: req.orderNo, code: true });
    rows.push({ label: '币种', value: req.currency });
    // 参考代码回显——用户汇款备注里写的就是它，详情页要能核对（否则提交后无从复查）
    if (isDeposit && req.refCode) rows.push({ label: '参考代码', value: req.refCode, code: true });
    if (isDeposit && req.transferDate) rows.push({ label: '转账日期', value: req.transferDate });
    rows.push({ label: isDeposit ? '付款账户' : '收款账户', value: `${req.bank || '—'} ${req.cardNo || ''}`.trim() });
    if (req.method) rows.push({ label: '通道', value: t(req.method) });
    // 出金费用（2026-11-04）：费率按下单时快照展示，手续费从金额内扣
    if (!isDeposit && req.feeRate != null) {
      rows.push({ label: '出金费率', value: `${req.feeRate}% · ${req.isCrossBorder ? t('跨境汇款') : t('本地出金')}` });
      rows.push({ label: '手续费', value: `${symbol}${formatExactAmount(req.feeAmount || 0)}` });
      rows.push({ label: '实际到账', value: `${symbol}${formatExactAmount(req.netAmount != null ? req.netAmount : req.amount)}` });
    }
    if (req.bankRef) rows.push({ label: '银行参考号', value: req.bankRef, code: true });
    if (isDeposit && req.evidence) {
      rows.push({
        label: '转账凭证',
        node: (
          <b className="hb-req-ev">
            <span className="hb-req-evname"><Upload size={13} aria-hidden="true" /> {req.evidence.name}</span>
            <button type="button" className="hb-req-inlinebtn" onClick={() => setPreviewOpen(true)}>{t('查看凭证')}</button>
          </b>
        ),
      });
    }
    rows.push({ label: '申请时间', value: req.createdAt });
    if (req.status === 'approved' && isDeposit) {
      rows.push({ label: '实际到账', value: `${symbol}${formatExactAmount(req.actualAmount ?? req.amount)}` });
    }
    if (req.status === 'approved') {
      rows.push({ label: '处理时间', value: `${req.handledAt}${req.handledBy ? ` · ${req.handledBy}` : ''}` });
    }
    if (req.status === 'requires_evidence') {
      rows.push({ label: '补传原因', value: req.requestEvidenceReason || '—', danger: true });
    }
    if (req.status === 'rejected') {
      rows.push({ label: '拒绝原因', value: req.rejectReason || '—', danger: true });
    }
  }

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar">
            <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#transactions')}><ArrowLeft size={20} /></button>
            <h1 className="hb-detailbar-title">{t(title)}</h1>
            <div className="hb-pills"><HbPill tone={statusTone(req)}>{t(statusLabel(req))}</HbPill></div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-svc-sum" style={{ marginTop: 0 }}>
            <div className="hb-svc-sum-k">{t(heroLabel)}</div>
            <div className="hb-svc-sum-v">{heroValue}</div>
            {heroSub ? <div className="hb-svc-sum-s">{heroSub}</div> : null}
          </div>

          <div className="hb-req-facts">
            {rows.map(row => (
              <div className="hb-kv" key={row.label}>
                <span>{t(row.label)}</span>
                {row.node || <b className={row.danger ? 'hb-req-danger' : row.code ? 'hb-req-code' : ''}>{row.value}</b>}
              </div>
            ))}
          </div>

          {req.status === 'requires_evidence' && (
            <>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,.pdf"
                style={{ display: 'none' }}
                onChange={handleEvidenceFile}
              />
              <div className="hb-req-upload" {...clickable(() => fileRef.current && fileRef.current.click())}>
                <Upload size={20} aria-hidden="true" />
                <strong>{t('补传转账凭证')}</strong>
                <span>{t('上传清晰凭证后重新提交核对')}</span>
              </div>
            </>
          )}

          {/* 出金撤单（2026-11-04 · 集团 FR-05「审批通过前可撤单」）：仅待处理单、仅本人；撤销即时释放冻结 */}
          {!isDeposit && !isExchange && req.status === 'pending' && (
            confirmCancel ? (
              <div className="hb-req-confirm">
                <p>{t('撤销后本单将终止，冻结金额立即释放。确认撤销？')}</p>
                <div className="hb-req-confirm-actions">
                  <HbButton variant="outline" onClick={() => setConfirmCancel(false)}>{t('取消')}</HbButton>
                  <HbButton
                    variant="danger"
                    onClick={() => {
                      if (cancelWithdrawRequest(req.id)) { setConfirmCancel(false); force(n => n + 1); }
                    }}
                  >{t('确认撤销')}</HbButton>
                </div>
              </div>
            ) : (
              <div className="hb-req-actions">
                <HbButton variant="outline" block onClick={() => setConfirmCancel(true)}>{t('撤销提现申请')}</HbButton>
              </div>
            )
          )}

          {isExchange && (
            <p className="hb-req-note">{t('换汇由人工在银行内处理，不承诺时效与汇率，以银行实际成交汇率为准')}</p>
          )}
        </div>
      </div>

      {previewOpen && req.evidence && (
        <ImageLightbox src={getEvidencePreview(req)} title={`${t('转账凭证')} · ${req.evidence.name}`} onClose={() => setPreviewOpen(false)} />
      )}
    </div>
  );
}
