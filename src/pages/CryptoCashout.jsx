import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowDownUp, Banknote, Check, ChevronDown,
} from 'lucide-react';
import {
  bankCards, BANK_CARD_STATUS, conversionConfig, cryptoAssets,
  cryptoBalanceOf, currentUser, getConversionQuote, getMinWithdraw,
  getWithdrawQuote, submitVatpCashout, formatMoney,
} from '../mock/data';
import { VATP_ENTITY } from '../mock/services';
import { fmtCrypto } from '../components/CryptoBits';
import { useLang } from '../i18n';
import { HbButton, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

// 数币出金（2026-12-15 · VATP 诉求①）：兑换与出金一次提交。
// 版式沿用数币兑换页的「上下双卡 + 交换键」，但方向固定数币→法币（交换键置灰）；
// 到账币种跟随所选银行户口（bc1=HKD / bc2=USD）；收款户口只列已验证白名单且币种在
// 兑换支持范围内。提交落两张单：兑换单即时执行（报价提交时锁定），出金单走既有
// 资金审核（submitVatpCashout，双向回链）。
const PAIR_LINE = (rate, from, to) => `1 ${from} = ${rate} ${to}`;

export default function CryptoCashout({ navigate, goBack, setToast }) {
  const { t } = useLang();
  const [asset, setAsset] = useState('USDT');
  const [amount, setAmount] = useState('');
  const [cardId, setCardId] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [acked, setAcked] = useState(false);
  const [error, setError] = useState('');
  const [picker, setPicker] = useState(null); // 'asset' | 'card' | null
  const [feesOpen, setFeesOpen] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const balances = cryptoBalanceOf(currentUser.id);
  const bal = balances[asset] || { available: 0, frozen: 0, locked: 0 };
  // 收款户口：已通过白名单验证、且户口币种在兑换支持范围内（币种跟随户口）
  const cards = bankCards.filter((c) => c.userId === currentUser.id
    && c.whitelistStatus === BANK_CARD_STATUS.VERIFIED
    && conversionConfig.fiats.includes(c.currency));
  const card = cards.find((c) => c.id === cardId) || cards[0] || null;
  const fiat = card ? card.currency : 'HKD';
  const assets = cryptoAssets.filter((a) => conversionConfig.assets.includes(a.code));

  useEffect(() => {
    if (cards.length && !cards.some((c) => c.id === cardId)) setCardId(cards[0].id);
    if (!cards.length) setCardId('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards.length]);

  const quote = useMemo(
    () => getConversionQuote({ direction: 'crypto_to_fiat', asset, fiat, amount }),
    [asset, fiat, amount, nonce],
  );
  const remaining = quote.ok ? Math.max(0, Math.ceil((quote.expiresAt - nowTick) / 1000)) : 0;
  const expired = quote.ok && remaining <= 0;
  const receive = quote.ok ? quote.receive : 0;
  // 出金腿按兑换净入账落额：手续费按户口地区本地/跨境两档，从出金金额中扣除（净到账 = 全额 - 手续费）
  const wdQuote = card ? getWithdrawQuote(fiat, receive, card) : { rate: 0, fee: 0, net: 0, isCross: false };
  const minWithdraw = card ? getMinWithdraw(fiat) : 0;
  const belowMin = quote.ok && receive > 0 && receive < minWithdraw;
  const canSubmit = quote.ok && !expired && !!card && !belowMin;
  const fillAll = () => {
    if (!bal.available) return;
    setAmount(String(Math.floor(bal.available * 100) / 100));
    setError('');
  };
  // 报价错误里带 {n} {c}（最小/最大额度）时把具体数字填回去；先 t() 再替换（与兑换页一致）
  const errorText = (res) => {
    if (!res || res.ok || !res.error) return '';
    let msg = t(res.error);
    Object.entries(res.errorVars || {}).forEach(([k, v]) => { msg = msg.replace(`{${k}}`, String(v)); });
    return msg;
  };
  const refreshQuote = () => {
    setNonce((n) => n + 1);
    setNowTick(Date.now());
  };
  const quoteError = amount && Number(amount) > 0 && !quote.ok ? errorText(quote) : '';
  const submit = () => {
    setError('');
    if (!amount || Number(amount) <= 0) { setError(t('请输入有效金额')); return; }
    if (!card) { setError(t('请选择收款户口')); return; }
    if (!quote.ok) { setError(errorText(quote)); return; }
    if (expired) { setError(t('报价已过期，请刷新后重试')); return; }
    setAcked(false);
    setConfirmOpen(true);
  };
  const confirm = () => {
    if (!acked) return;
    const res = submitVatpCashout({ asset, amount, cardId: card.id });
    if (!res.ok) {
      setConfirmOpen(false);
      setError(res.error ? t(res.error) : t('提交失败，请稍后重试'));
      return;
    }
    setConfirmOpen(false);
    setToast?.(t('兑换已完成，出金已提交审核'));
    navigate('#transactions/withdraw');
  };
  const receiveText = quote.ok ? formatMoney(quote.receive) : '—';
  const rateText = quote.ok
    ? PAIR_LINE(quote.effectiveRate.toFixed(4), asset, fiat)
    : PAIR_LINE(conversionConfig.rates[`${asset}-${fiat}`] || '—', asset, fiat);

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
                {t('数币出金')}
              </h1>
            </div>
            <button
              type="button"
              className="hb-detailbar-action hb-detailbar-end"
              onClick={() => navigate('#transactions/withdraw')}
            >
              {t('出金记录')}
            </button>
          </div>
        </div>

        <div className="hb-body">
          <section className="xch-card">
            <div className="xch-card-h">
              <span className="xch-k">{t('卖出')}</span>
              <button type="button" className="xch-ccy" onClick={() => setPicker('asset')}>
                {asset}<span aria-hidden="true">⌄</span>
              </button>
              <span className="xch-side">{t('可用余额')} {fmtCrypto(bal.available)}</span>
            </div>
            <div className="xch-amt">
              <input
                type="number"
                inputMode="decimal"
                aria-label={t('转换数量')}
                placeholder="0.00"
                value={amount}
                onChange={(e) => { setAmount(e.target.value); setError(''); }}
              />
              <button type="button" className="xch-all" onClick={fillAll}>{t('全部')}</button>
            </div>
            {quoteError ? <p className="xch-err" style={{ marginTop: 6 }}>{quoteError}</p> : null}
          </section>
          <div className="xch-swap">
            {/* 方向固定数币→法币（出金场景），交换键只作版式占位 */}
            <button type="button" className="xch-swap-btn" disabled aria-label={t('方向为数币兑法币')}>
              <ArrowDownUp size={16} />
            </button>
          </div>
          <section className="xch-card">
            <div className="xch-card-h">
              <span className="xch-k">{t('买入')}</span>
              <span className="xch-ccy">{fiat}</span>
              <span className="xch-side">{t('随收款户口')}</span>
            </div>
            <div className="xch-out">
              <input type="text" aria-label={t('预计到账')} placeholder="0.00" value={receiveText} readOnly />
              <span>{fiat}</span>
            </div>
          </section>
          <div className="xch-rate">
            <span>{rateText}</span>
            {quote.ok ? (
              expired ? (
                <>
                  <span className="xch-timer is-warn">{t('已过期')}</span>
                  <button type="button" className="xch-more" onClick={refreshQuote}>{t('刷新报价')}</button>
                </>
              ) : (
                <span className="xch-timer">{t('锁定')} {remaining}s</span>
              )
            ) : null}
          </div>
          {quote.ok ? (
            <button type="button" className="xch-fees-toggle" onClick={() => setFeesOpen(true)}>
              {t('费用说明')}<span aria-hidden="true">›</span>
            </button>
          ) : null}
          <div className="xch-sub">{t('收款户口')}</div>
          {card ? (
            <button
              type="button"
              className="xch-pick"
              aria-label={t('选择收款户口')}
              onClick={() => setPicker('card')}
            >
              <span className="hb-listrow-icon" aria-hidden="true"><Banknote size={15} /></span>
              <span className="hb-listrow-label">
                <span className="hb-listrow-title">{card.bank}</span>
                <span className="hb-listrow-sub">{card.maskedNo} · {card.currency}</span>
              </span>
              <ChevronDown size={16} className="xch-pick-chev" aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="convert-empty" onClick={() => navigate('#bank-cards')}>
              {t('还没有可用的收款户口')} · {t('去添加')}
            </button>
          )}
          {belowMin ? (
            <p className="xch-err">{t('兑换后金额未达 {cur} 最低出金要求 {amt}').replace('{cur}', fiat).replace('{amt}', formatMoney(minWithdraw))}</p>
          ) : null}
          {error ? <p className="xch-err">{error}</p> : null}
          <div className="xch-cta">
            <HbButton block disabled={!canSubmit} onClick={submit}>
              {t('确认出金')}
            </HbButton>
            <p className="xch-note">{t('兑换即时执行；出金申请经平台复核后转账至您的银行户口。')}</p>
          </div>
        </div>
      </div>
      <HbSheet open={picker === 'asset'} title={t('选择币种')} onClose={() => setPicker(null)}>
        {assets.map((a) => (
          <button
            key={a.code}
            type="button"
            className={`hb-listrow${a.code === asset ? ' convert-pick is-on' : ''}`}
            aria-pressed={a.code === asset}
            onClick={() => { setAsset(a.code); setAmount(''); setError(''); setPicker(null); setNonce((n) => n + 1); }}
          >
            <span className="hb-listrow-label">
              <span className="hb-listrow-title">{a.code}</span>
            </span>
            {a.code === asset ? <Check size={16} className="hb-checkmark" aria-hidden="true" /> : null}
          </button>
        ))}
      </HbSheet>
      <HbSheet open={picker === 'card'} title={t('选择收款户口')} onClose={() => setPicker(null)}>
        {cards.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`hb-listrow convert-pick${cardId === c.id ? ' is-on' : ''}`}
            aria-pressed={cardId === c.id}
            onClick={() => { setCardId(c.id); setError(''); setPicker(null); }}
          >
            <span className="hb-listrow-icon" aria-hidden="true"><Banknote size={15} /></span>
            <span className="hb-listrow-label">
              <span className="hb-listrow-title">{c.bank}</span>
              <span className="hb-listrow-sub">{c.maskedNo} · {c.currency}</span>
            </span>
            {cardId === c.id ? <Check size={16} className="hb-checkmark" aria-hidden="true" /> : null}
          </button>
        ))}
        <button
          type="button"
          className="convert-empty"
          style={{ marginTop: 'var(--hb-s4)' }}
          onClick={() => { setPicker(null); navigate('#bank-cards'); }}
        >
          {t('管理银行户口')}
        </button>
      </HbSheet>
      {quote.ok ? (
        <HbSheet open={feesOpen} title={t('费用说明')} onClose={() => setFeesOpen(false)}>
          <div className="xch-fees xch-fees--sheet">
            <div className="hb-kv"><span>{t('参考汇率')}</span><b>1 {asset} = {quote.rate} {fiat}</b></div>
            <div className="hb-kv"><span>{t('点差')}</span><b>{quote.spreadPct}%</b></div>
            <div className="hb-kv"><span>{t('转换手续费')} {quote.feePct}%</span><b>{quote.feeAmount.toFixed(2)} {quote.feeUnit}</b></div>
            <div className="hb-kv"><span>{t('网络费')}</span><b>{quote.networkFee} {asset}</b></div>
            <div className="hb-kv"><span>{t('出金手续费')} {wdQuote.rate}%</span><b>{wdQuote.fee.toFixed(2)} {fiat}</b></div>
          </div>
        </HbSheet>
      ) : null}
      <HbSheet open={confirmOpen && quote.ok} title={t('确认出金')} onClose={() => setConfirmOpen(false)}>
        <div className="hb-sheet-sub">
          <p className="hb-sheet-sub-title">{fmtCrypto(Number(amount))} {asset}</p>
          <p className="hb-sheet-sub-when">{t('转入户口')} {fiat} {formatMoney(wdQuote.net > 0 ? wdQuote.net : 0)}</p>
        </div>
        <div className="hb-kv"><span>{t('兑换得')}</span><b>{fiat} {formatMoney(receive)}</b></div>
        <div className="hb-kv"><span>{t('出金手续费')} {wdQuote.rate}%</span><b>{fiat} {wdQuote.fee.toFixed(2)}</b></div>
        <div className="hb-kv"><span>{t('有效汇率')}</span><b>1 {asset} = {quote.ok ? quote.effectiveRate.toFixed(4) : '—'} {fiat}</b></div>
        <div className="hb-kv"><span>{t('收款户口')}</span><b>{card ? `${card.bank} ${card.maskedNo}` : '—'}</b></div>
        <div className="hb-kv"><span>{t('报价有效期')}</span><b>{remaining}s</b></div>
        <label className="hb-check" style={{ marginTop: 'var(--hb-s3)' }}>
          <input type="checkbox" checked={acked} onChange={(e) => setAcked(e.target.checked)} />
          <span>{t('我已核对金额、汇率、费用与收款信息，确认不可撤销')}</span>
        </label>
        <div className="hb-note" style={{ marginBottom: 'var(--hb-s4)' }}>
          <AlertTriangle size={14} />
          <span>{t('兑换执行后不可撤销；出金到账时间以银行处理为准。')}</span>
        </div>
        <HbButton block disabled={!acked || expired} onClick={confirm}>
          {t('确认提交')}
        </HbButton>
      </HbSheet>
      <p className="hb-cw-account hb-cw-account--foot">
        {t('数字资产兑换及出金服务由 {entity} 提供').replace('{entity}', t(VATP_ENTITY))}
      </p>
    </div>
  );
}
