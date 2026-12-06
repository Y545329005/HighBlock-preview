import { useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { exchangeRates, getAvailableCash, exchangeRequests, submitExchangeRequest, formatMoney } from '../mock/data';
import { useLang } from '../i18n';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 只列三种对客可得的方向：HKD→USD、USD→HKD、CNH→HKD。
// 原 exchangeRates 里同时有 cny-hkd 与 cnh-hkd，是同一枚人民币的两个键，界面同时露出会让人以为
// 能换两次；基金以 CNH 计价，这里统一走 cnh-hkd（钱包键仍是 cny，walletKeyOf 负责归一）。
const pairs = ['hkd-usd', 'usd-hkd', 'cnh-hkd'];

// 换汇（2026-08-19 老板确认：换汇由人工在银行内处理，不对客承诺时效与汇率）
// 流程：提交申请（记录参考汇率）→ 人工换汇 → 后台按实际成交汇率上账
// 参考汇率仅用于估算，最终以银行成交为准
//
// 2026-12-06：按新基座换皮（结构不变），并接回完整链路。
// 可用余额与资金页同口径（余额 − 申购冻结 − 在途提现 − 在途换汇），
// 不再读 wallet.balance（那是不扣冻结的毛余额，会让人以为能卖超过可用的钱）。
export default function Exchange({ navigate, goBack }) {
  const { t } = useLang();
  const [pair, setPair] = useState(pairs[0]);
  const [amount, setAmount] = useState('');

  const rate = exchangeRates[pair];
  const amountNum = parseFloat(amount) || 0;
  const estimate = Math.round(amountNum * rate.rate * 100) / 100;

  const fromBalance = getAvailableCash(rate.from);

  const handleSubmit = () => {
    const ok = submitExchangeRequest({ from: rate.from, to: rate.to, amount: amountNum });
    if (!ok) return;
    const req = exchangeRequests[0]; // 新申请 unshift 到头部
    navigate(`#fund-request/${req.id}`);
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#asset')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('换汇')}
              </h1>
            </div>
            <button
              type="button"
              className="hb-detailbar-action hb-detailbar-end"
              onClick={() => navigate('#transactions/exchange')}
            >
              {t('记录')}
            </button>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-note">
            <ShieldCheck size={14} />
            <span>{t('换汇由人工在银行内处理，不承诺时效与汇率，以银行实际成交汇率为准')}</span>
          </div>

          <div className="hb-sec" style={{ marginTop: 0 }}>
            <div className="hb-sec-h">{t('选择币种对')}</div>
            <div className="hb-docs-filter" style={{ margin: '0 0 2px' }}>
              {pairs.map(p => (
                <button
                  key={p}
                  type="button"
                  className={`hb-docs-chip${pair === p ? ' is-on' : ''}`}
                  onClick={() => { setPair(p); setAmount(''); }}
                >
                  {p.toUpperCase().replace('-', ' → ')}
                </button>
              ))}
            </div>
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">
              {t('卖出')} {rate.from}
              <small>{t('可用余额')} {formatMoney(fromBalance)}</small>
            </div>
            <label className="hb-field exchange-amount">
              <span>{t('卖出金额')}</span>
              <input
                type="text"
                inputMode="decimal"
                placeholder={t('输入金额')}
                value={amount}
                onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
              />
            </label>
            <div className="hb-kv">
              <span>{t('参考汇率')}</span>
              <b>1 {rate.from} = {rate.rate} {rate.to}</b>
            </div>
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">
              {t('买入')} {rate.to}
              <small>{t('估算')}</small>
            </div>
            <div className="hb-svc-sum">
              <div className="hb-svc-sum-k">{t('估算到账')}</div>
              <div className="hb-svc-sum-v">
                {formatMoney(estimate)} <em>{rate.to}</em>
              </div>
              <div className="hb-svc-sum-s">
                {t('估算结果仅供参考，实际以银行成交汇率为准')}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 'var(--hb-s6)' }}>
            <HbButton
              block
              disabled={amountNum <= 0 || amountNum > fromBalance}
              onClick={handleSubmit}
            >
              {t('提交换汇申请')}
            </HbButton>
          </div>
        </div>
      </div>
    </div>
  );
}
