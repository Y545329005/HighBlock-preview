import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowDownUp, Check, Wallet,
} from 'lucide-react';
import {
  conversionConfig, getConversionQuote, submitConversionOrder,
  cryptoAssets, cryptoBalanceOf, outboundAddressesOf,
  currentUser, getAvailableCash,
  formatMoney,
} from '../mock/data';
import { fmtCrypto } from '../components/CryptoBits';
import { useLang } from '../i18n';
import { HbButton, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

// 数币兑换（2026-12-10 建页；2026-12-14 重排为「上下双卡 + 交换键」）
//
// 第一性原理：这是「钱换形态」的不可逆动作，报价有时效、资金要冻结、运营要复核。
// 旧版把方向、资产、法币拆成三段筹码压在金额前面，主任务被推到第三屏；方向与币种本是一件事。
// 现在：卖出卡（币种 + 金额 + 全部）→ 交换键 → 买入卡（币种 + 预计到账）→ 汇率与费用
// → 收款方式 → 提交。货币兑换是另一条独立路径，两页只共用 hb-* 基础件。
//
// param（2026-12-15 · VATP）：#convert/fiat_to_crypto 来自出金页「持有数币」入口——
// 法币在到账侧（方向与默认一致），真正的差别是记单来源：source='fiat-withdraw'。
const PAIR_LINE = (rate, from, to) => `1 ${from} = ${rate} ${to}`;

// 汇率行以「卖出币种」为主语：法币兑数币时写成 1 HKD = 0.1289 USDT，
// 否则用户卖 HKD 却读到「1 USDT = 7.7567 HKD」，得在脑子里做一次倒数。
const rateLine = (quote, isCryptoIn, asset, fiat) => {
  if (!quote.ok) {
    const ref = conversionConfig.rates[`${asset}-${fiat}`];
    return PAIR_LINE(ref || '—', asset, fiat);
  }
  const eff = quote.effectiveRate;
  if (isCryptoIn) return PAIR_LINE(eff.toFixed(4), asset, fiat);
  return eff > 0 ? PAIR_LINE((1 / eff).toFixed(4), fiat, asset) : PAIR_LINE('—', fiat, asset);
};

// 买入位反向换算（2026-12-14）：用户既能说「卖出多少」，也能说「到账多少」。
// 倒推必须把点差、手续费、网络费一起算进去，否则输入到账 30,000 实际只能拿到 29,99x。
const sellFromReceive = (receive, { isCryptoIn, rate, spreadPct, feePct, networkFee }) => {
  const eff = rate * (1 - spreadPct / 100);
  const feeLeft = 1 - feePct / 100;
  if (!(eff > 0) || !(feeLeft > 0) || !(receive > 0)) return 0;
  const net = Number(networkFee) || 0;
  return isCryptoIn
    ? receive / (eff * feeLeft) + net
    : ((receive + net) * eff) / feeLeft;
};

// 输入框里不放千分位：带逗号的值回填后再解析会只剩整数部分。
const plainAmount = (v, digits = 2) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  const factor = 10 ** digits;
  return String(Math.round(n * factor) / factor);
};

export default function Convert({ navigate, goBack, setToast, param }) {
  const { t } = useLang();
  const entrySource = param === 'fiat_to_crypto' ? 'fiat-withdraw' : '';
  const [direction, setDirection] = useState('crypto_to_fiat');
  const [asset, setAsset] = useState('USDT');
  const [fiat, setFiat] = useState('HKD');
  const [amount, setAmount] = useState('');
  // 买入位可编辑：side 记住最后键入的一侧，另一侧由报价/反解算出来。
  const [side, setSide] = useState('sell');
  const [receiveDraft, setReceiveDraft] = useState('');
  const [addressId, setAddressId] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [acked, setAcked] = useState(false);
  const [error, setError] = useState('');
  const [picker, setPicker] = useState(null); // 'from' | 'to' | null
  const [showFees, setShowFees] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [nowTick, setNowTick] = useState(Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const isCryptoIn = direction === 'crypto_to_fiat';
  const balances = cryptoBalanceOf(currentUser.id);
  const bal = balances[asset] || { available: 0, frozen: 0, locked: 0 };
  const cash = getAvailableCash(fiat);
  const addresses = outboundAddressesOf(currentUser.id)
    .filter((a) => a.status === 'active' && a.whitelist?.[asset] === 'active');
  const assets = cryptoAssets.filter((a) => conversionConfig.assets.includes(a.code));
  const fiats = conversionConfig.fiats;

  useEffect(() => {
    if (addresses.length && !addresses.some((a) => a.id === addressId)) setAddressId(addresses[0].id);
    if (!addresses.length) setAddressId('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset, addresses.length]);

  const quote = useMemo(
    () => getConversionQuote({ direction, asset, fiat, amount }),
    [direction, asset, fiat, amount, nonce],
  );
  const remaining = quote.ok ? Math.max(0, Math.ceil((quote.expiresAt - nowTick) / 1000)) : 0;
  const expired = quote.ok && remaining <= 0;
  const sellUnit = isCryptoIn ? asset : fiat;
  const buyUnit = isCryptoIn ? fiat : asset;
  const available = isCryptoIn ? bal.available : cash;
  // 数币兑法币的到账落在平台法币钱包，不需要再选收款对象；
  // 法币兑数币要有白名单提币地址承接买入的币。
  const canSubmit = quote.ok && !expired && (isCryptoIn || !!addressId);

  const switchDir = () => {
    setDirection(isCryptoIn ? 'fiat_to_crypto' : 'crypto_to_fiat');
    setAmount('');
    setReceiveDraft('');
    setSide('sell');
    setError('');
    setNonce((n) => n + 1);
  };

  const fillAll = () => {
    if (!available) return;
    setAmount(String(isCryptoIn ? Math.floor(available * 100) / 100 : available));
    setSide('sell');
    setError('');
  };

  const onSellChange = (v) => {
    setAmount(v);
    setSide('sell');
    setError('');
  };

  // 键入「买入 / 到账」：反解卖出额，报价仍以卖出额为输入重算
  const onReceiveChange = (v) => {
    const clean = v.replace(/[^0-9.]/g, '');
    setReceiveDraft(clean);
    setSide('buy');
    setError('');
    const n = Number(clean);
    if (!clean || !(n > 0)) { setAmount(''); return; }
    const conf = conversionConfig;
    const sell = sellFromReceive(n, {
      isCryptoIn,
      rate: conf.rates[`${asset}-${fiat}`] || 0,
      spreadPct: conf.spreadPct,
      feePct: conf.feePct,
      networkFee: conf.networkFee[asset] || 0,
    });
    setAmount(sell > 0 ? plainAmount(sell, 2) : '');
  };

  // 离开买入框不回写数字：反向换算只差一两分（卖出额已按分取整），
  // 把 30,000 改成 30,000.03 反而像出错；确认弹层始终以报价为准。

  const refreshQuote = () => {
    setNonce((n) => n + 1);
    setNowTick(Date.now());
  };

  // 报价错误里带 {n} {c}（最小/最大额度）时把具体数字填回去：
  // 否则用户只看到一句「最小兑换额」，不知道到底要多少。
  const errorText = (res) => {
    if (!res || res.ok || !res.error) return '';
    let msg = t(res.error);
    Object.entries(res.errorVars || {}).forEach(([k, v]) => { msg = msg.replace(`{${k}}`, String(v)); });
    return msg;
  };

  const submit = () => {
    setError('');
    if (!amount || Number(amount) <= 0) { setError(t('请输入有效金额')); return; }
    if (!quote.ok) { setError(errorText(quote)); return; }
    if (expired) { setError(t('报价已过期，请刷新后重试')); return; }
    if (!isCryptoIn && !addressId) { setError(t('请选择已启用的提币地址')); return; }
    setAcked(false);
    setConfirmOpen(true);
  };

  const confirm = () => {
    if (!acked) return;
    const res = submitConversionOrder({ direction, asset, fiat, amount, addressId, source: entrySource });
    if (!res.ok) {
      setConfirmOpen(false);
      setError(errorText(res));
      return;
    }
    setConfirmOpen(false);
    setToast?.(t('转换申请已提交，等待复核'));
    navigate('#transactions/convert');
  };

  const address = addresses.find((a) => a.id === addressId);
  const receiveText = quote.ok
    ? isCryptoIn ? formatMoney(quote.receive) : fmtCrypto(quote.receive)
    : '—';
  // 键入侧保留原文，另一侧用报价值回填（不带千分位，便于二次编辑）
  const receiveFieldText = side === 'buy'
    ? receiveDraft
    : (quote.ok ? plainAmount(quote.receive, 2) : '');
  const quoteError = amount && Number(amount) > 0 && !quote.ok ? errorText(quote) : '';

  // 选择面板：只列当前方向允许的一侧币种（资产或法币）
  const pickOptions = picker === 'from'
    ? (isCryptoIn ? assets.map((a) => ({ key: a.code, label: a.code })) : fiats.map((f) => ({ key: f, label: f })))
    : (isCryptoIn ? fiats.map((f) => ({ key: f, label: f })) : assets.map((a) => ({ key: a.code, label: a.code })));
  const pickValue = picker === 'from' ? sellUnit : buyUnit;

  const choose = (key) => {
    if (picker === 'from') {
      if (isCryptoIn) setAsset(key); else setFiat(key);
    } else if (isCryptoIn) setFiat(key); else setAsset(key);
    setAmount('');
    setReceiveDraft('');
    setSide('sell');
    setError('');
    setNonce((n) => n + 1);
    setPicker(null);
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
                {t('数币兑换')}
              </h1>
            </div>
            <button
              type="button"
              className="hb-detailbar-action hb-detailbar-end"
              onClick={() => navigate('#transactions/convert')}
            >
              {t('转换记录')}
            </button>
          </div>
        </div>

        <div className="hb-body">
          <section className="xch-card">
            <div className="xch-card-h">
              <span className="xch-k">{t('卖出')}</span>
              <button type="button" className="xch-ccy" onClick={() => setPicker('from')}>
                {sellUnit}<span aria-hidden="true">⌄</span>
              </button>
              <span className="xch-side">
                {t('可用余额')} {isCryptoIn ? fmtCrypto(available) : formatMoney(available)}
              </span>
            </div>
            <div className="xch-amt">
              <input
                id="convert-amount"
                type="number"
                inputMode="decimal"
                aria-label={isCryptoIn ? t('转换数量') : t('转换金额')}
                placeholder="0.00"
                value={amount}
                onChange={(e) => onSellChange(e.target.value)}
              />
              <button type="button" className="xch-all" onClick={fillAll}>{t('全部')}</button>
            </div>
            {quoteError ? <p className="xch-err" style={{ marginTop: 6 }}>{quoteError}</p> : null}
          </section>

          <div className="xch-swap">
            <button type="button" className="xch-swap-btn" aria-label={t('切换币种')} onClick={switchDir}>
              <ArrowDownUp size={16} />
            </button>
          </div>

          <section className="xch-card">
            <div className="xch-card-h">
              <span className="xch-k">{t('买入')}</span>
              <button type="button" className="xch-ccy" onClick={() => setPicker('to')}>
                {buyUnit}<span aria-hidden="true">⌄</span>
              </button>
              <span className="xch-side">{t('预计到账')}</span>
            </div>
            <div className="xch-out">
              <input
                id="convert-receive"
                type="text"
                inputMode="decimal"
                aria-label={t('预计到账')}
                placeholder="0.00"
                value={receiveFieldText}
                onChange={(e) => onReceiveChange(e.target.value)}
              />
              <span>{buyUnit}</span>
            </div>
          </section>

          <div className="xch-rate">
            <span>{rateLine(quote, isCryptoIn, asset, fiat)}</span>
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
            <button type="button" className="xch-fees-toggle" onClick={() => setShowFees((v) => !v)}>
              {t('费用说明')}<span aria-hidden="true">›</span>
            </button>
          ) : null}

          {showFees && quote.ok ? (
            <div className="xch-fees">
              <div className="hb-kv"><span>{t('参考汇率')}</span><b>1 {asset} = {quote.rate} {fiat}</b></div>
              <div className="hb-kv"><span>{t('点差')}</span><b>{quote.spreadPct}%</b></div>
              <div className="hb-kv"><span>{t('转换手续费')} {quote.feePct}%</span><b>{quote.feeAmount.toFixed(2)} {quote.feeUnit}</b></div>
              <div className="hb-kv"><span>{t('网络费')}</span><b>{quote.networkFee} {asset}</b></div>
            </div>
          ) : null}

          <div className="xch-sub">{isCryptoIn ? t('到账') : t('收款地址')}</div>
          {isCryptoIn ? (
            /* 数币兑法币的到账落在平台法币钱包（2026-12-14 口径），不再选收款户口：
               到账后想出金走资金页提现，少一条「币直接卖进户口」的斜路。 */
            <div className="hb-kv">
              <span>{t('平台法币钱包')}</span>
              <b>{fiat}</b>
            </div>
          ) : (
            addresses.length ? addresses.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`hb-listrow convert-pick${addressId === a.id ? ' is-on' : ''}`}
                aria-pressed={addressId === a.id}
                onClick={() => setAddressId(a.id)}
              >
                <span className="hb-listrow-icon" aria-hidden="true"><Wallet size={15} /></span>
                <span className="hb-listrow-label">
                  <span className="hb-listrow-title">{a.label}</span>
                  <span className="hb-listrow-sub">{a.address.slice(0, 8)}…{a.address.slice(-6)}</span>
                </span>
                {addressId === a.id ? <Check size={16} className="hb-checkmark" aria-hidden="true" /> : null}
              </button>
            )) : (
              <button type="button" className="convert-empty" onClick={() => navigate('#crypto-addresses')}>
                {t('还没有启用的提币地址')} · {t('去添加')}
              </button>
            )
          )}

          {error ? <p className="xch-err">{error}</p> : null}

          <div className="xch-cta">
            <HbButton block disabled={!canSubmit} onClick={submit}>
              {t('确认转换')}
            </HbButton>
            <p className="xch-note">{t('提交后冻结对应资产，运营复核通过后执行；失败原路退回。')}</p>
          </div>
        </div>
      </div>

      <HbSheet
        open={!!picker}
        title={t('选择币种')}
        onClose={() => setPicker(null)}
      >
        {pickOptions.map((o) => (
          <button
            key={o.key}
            type="button"
            className={`hb-listrow${o.key === pickValue ? ' convert-pick is-on' : ''}`}
            aria-pressed={o.key === pickValue}
            onClick={() => choose(o.key)}
          >
            <span className="hb-listrow-label">
              <span className="hb-listrow-title">{o.label}</span>
            </span>
            {o.key === pickValue ? <Check size={16} className="hb-checkmark" aria-hidden="true" /> : null}
          </button>
        ))}
      </HbSheet>

      <HbSheet open={confirmOpen && quote.ok} title={t('确认转换')} onClose={() => setConfirmOpen(false)}>
        <div className="hb-sheet-sub">
          <p className="hb-sheet-sub-title">
            {isCryptoIn ? `${fmtCrypto(Number(amount))} ${asset}` : `${formatMoney(Number(amount))} ${fiat}`}
          </p>
          <p className="hb-sheet-sub-when">{t('预计到账')} {receiveText} {buyUnit}</p>
        </div>

        <div className="hb-kv">
          <span>{t('方向')}</span>
          <b>{isCryptoIn ? t('数币兑法币') : t('法币兑数币')}</b>
        </div>
        <div className="hb-kv">
          <span>{t('有效汇率')}</span>
          <b>1 {asset} = {quote.ok ? quote.effectiveRate.toFixed(4) : '—'} {fiat}</b>
        </div>
        <div className="hb-kv">
          <span>{t('收款')}</span>
          <b>{isCryptoIn ? `${t('平台法币钱包')} · ${fiat}` : (address ? address.label : '—')}</b>
        </div>
        <div className="hb-kv">
          <span>{t('报价有效期')}</span>
          <b>{remaining}s</b>
        </div>

        <label className="hb-check" style={{ marginTop: 'var(--hb-s3)' }}>
          <input type="checkbox" checked={acked} onChange={(e) => setAcked(e.target.checked)} />
          <span>{t('我已核对金额、汇率、费用与收款信息，确认不可撤销')}</span>
        </label>

        <div className="hb-note" style={{ marginBottom: 'var(--hb-s4)' }}>
          <AlertTriangle size={14} />
          <span>{t('转换执行后不可撤销；实际到账以运营成交回执为准。')}</span>
        </div>

        <HbButton block disabled={!acked || expired} onClick={confirm}>
          {t('确认提交')}
        </HbButton>
      </HbSheet>
    </div>
  );
}
