import { useState } from 'react';
import { ArrowLeft, ArrowDownUp, Check } from 'lucide-react';
import { exchangeRates, getAvailableCash, exchangeRequests, submitExchangeRequest, formatMoney } from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 换汇（2026-08-19 老板确认：换汇由人工在银行内处理，不对客承诺时效与汇率）
// 流程：提交申请（记录参考汇率）→ 人工换汇 → 后台按实际成交汇率上账
//
// 2026-12-14 重排为「上下双卡 + 交换键」：
// 旧版把方向做成三枚字符串胶囊（HKD → USD / USD → HKD / CNH → HKD），金额与结果被汇率行隔开，
// 要滚动才能同时看到「给多少 / 得多少」。现在两侧各一张卡、中间一枚交换键，金额与结果同屏。
// 货币兑换与数币兑换是两条独立维护的路径，只共用 hb-* 基础件，不互相引用。
// 支持的方向只有数据层真有汇率的三条（CNY 与 CNH 是同一枚人民币的两个键，界面只露 CNH）。
const PAIR_LIST = ['HKD-USD', 'USD-HKD', 'CNH-HKD'].map((key) => {
  const [from, to] = key.split('-');
  return { key: key.toLowerCase(), from, to };
});
const FROM_LIST = PAIR_LIST.map((p) => p.from);

const pairOf = (from) => {
  const hit = PAIR_LIST.find((p) => p.from === from) || PAIR_LIST[0];
  const rate = exchangeRates[hit.key];
  return { ...hit, rate: rate ? rate.rate : 0 };
};

// 买入位可编辑（2026-12-14）：两侧都能输入，另一侧按汇率即时算出。
// 输入框不放千分位，否则回填后再解析只剩整数部分。
const plainAmount = (v, digits = 2) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  const factor = 10 ** digits;
  return String(Math.round(n * factor) / factor);
};

export default function Exchange({ navigate, goBack }) {
  const { t } = useLang();
  const [from, setFrom] = useState('HKD');
  const [amount, setAmount] = useState('');
  // side 记住最后键入的一侧；买入侧可编辑，另一侧即时换算
  const [side, setSide] = useState('sell');
  const [buyDraft, setBuyDraft] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  const pair = pairOf(from);
  // 只有数据层真有反向汇率时才允许翻方向；CNH → HKD 没有反向，交换键就此禁用而不是假装能换。
  const reverse = PAIR_LIST.find((p) => p.from === pair.to && p.to === pair.from);
  const amountNum = parseFloat(amount) || 0;
  const estimate = Math.round(amountNum * pair.rate * 100) / 100;
  const balance = getAvailableCash(pair.from);
  const over = amountNum > balance;
  const canSubmit = amountNum > 0 && !over;

  const pickFrom = (next) => {
    setFrom(next);
    setAmount('');
    setBuyDraft('');
    setSide('sell');
    setPickerOpen(false);
  };

  const swap = () => {
    if (!reverse) return;
    setFrom(pair.to);
    setAmount('');
    setBuyDraft('');
    setSide('sell');
  };

  const fillAll = () => {
    if (balance > 0) {
      setAmount(String(balance));
      setSide('sell');
    }
  };

  const onSellChange = (v) => {
    setAmount(v);
    setSide('sell');
  };

  const onBuyChange = (v) => {
    const clean = v.replace(/[^0-9.]/g, '');
    setBuyDraft(clean);
    setSide('buy');
    const n = Number(clean);
    if (!clean || !(n > 0) || !(pair.rate > 0)) { setAmount(''); return; }
    setAmount(plainAmount(n / pair.rate, 2));
  };

  // 键入侧保留原文，另一侧由汇率回填（不在 blur 时回写，避免 30,000 变 30,000.03）
  const buyFieldText = side === 'buy' ? buyDraft : (amount ? plainAmount(estimate, 2) : '');

  const handleSubmit = () => {
    const ok = submitExchangeRequest({ from: pair.from, to: pair.to, amount: amountNum });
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
          <section className="xch-card">
            <div className="xch-card-h">
              <span className="xch-k">{t('卖出')}</span>
              <button type="button" className="xch-ccy" onClick={() => setPickerOpen(true)}>
                {pair.from}<span aria-hidden="true">⌄</span>
              </button>
              <span className="xch-side">{t('可用余额')} {formatMoney(balance)}</span>
            </div>
            <div className="xch-amt">
              <input
                id="exchange-amount"
                type="text"
                inputMode="decimal"
                aria-label={t('卖出金额')}
                placeholder="0.00"
                value={amount}
                onChange={(e) => onSellChange(e.target.value.replace(/[^0-9.]/g, ''))}
              />
              <button type="button" className="xch-all" onClick={fillAll}>{t('全部')}</button>
            </div>
          </section>

          <div className="xch-swap">
            <button
              type="button"
              className="xch-swap-btn"
              aria-label={t('切换币种')}
              disabled={!reverse}
              onClick={swap}
            >
              <ArrowDownUp size={16} />
            </button>
          </div>

          <section className="xch-card">
            <div className="xch-card-h">
              <span className="xch-k">{t('买入')}</span>
              <span className="xch-ccy is-static">{pair.to}</span>
            </div>
            <div className="xch-out">
              <input
                id="exchange-receive"
                type="text"
                inputMode="decimal"
                aria-label={t('预计到账')}
                placeholder="0.00"
                value={buyFieldText}
                onChange={(e) => onBuyChange(e.target.value)}
              />
              <span>{pair.to}</span>
            </div>
          </section>

          <div className="xch-rate">
            <span>1 {pair.from} = {pair.rate} {pair.to}</span>
          </div>
          <p className="xch-note">{t('换汇由人工在银行内处理，以银行实际成交汇率为准')}</p>

          {over ? <p className="xch-err">{t('超出可用余额')}</p> : null}

          <div className="xch-cta">
            <HbButton block disabled={!canSubmit} onClick={handleSubmit}>
              {t('提交换汇申请')}
            </HbButton>
          </div>
        </div>
      </div>

      <HbSheet open={pickerOpen} title={t('选择币种')} onClose={() => setPickerOpen(false)}>
        {FROM_LIST.map((ccy) => {
          const target = pairOf(ccy).to;
          return (
            <button
              key={ccy}
              type="button"
              className={`hb-listrow${ccy === pair.from ? ' convert-pick is-on' : ''}`}
              aria-pressed={ccy === pair.from}
              onClick={() => pickFrom(ccy)}
            >
              <span className="hb-listrow-label">
                <span className="hb-listrow-title">{ccy} → {target}</span>
                <span className="hb-listrow-sub">
                  {t('可用余额')} {formatMoney(getAvailableCash(ccy))}
                </span>
              </span>
              {ccy === pair.from ? <Check size={16} className="hb-checkmark" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </HbSheet>
    </div>
  );
}
