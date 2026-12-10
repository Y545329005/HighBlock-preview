import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowLeftRight, Check, Landmark, Wallet,
} from 'lucide-react';
import {
  conversionConfig, getConversionQuote, submitConversionOrder,
  cryptoAssets, cryptoAssetOf, cryptoBalanceOf, outboundAddressesOf,
  bankCards, BANK_CARD_STATUS, currentUser, getAvailableCash,
  formatMoney,
} from '../mock/data';
import { fmtCrypto } from '../components/CryptoBits';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

// 数法转换（2026-12-10）
//
// 第一性原理：这是「钱换形态」的不可逆动作，报价有时效、资金要冻结、运营要复核。
// 页面只做四件事：选方向与资产 → 输入金额 → 看报价与费用 → 确认提交。
// 报价由数据层按「参考汇率 × (1−点差)」重算，提交时再算一次，不信任页面上的数字。
const DIRS = [
  { key: 'crypto_to_fiat', label: '数币兑法币' },
  { key: 'fiat_to_crypto', label: '法币兑数币' },
];

export default function Convert({ navigate, goBack, setToast }) {
  const { t } = useLang();
  const [direction, setDirection] = useState('crypto_to_fiat');
  const [asset, setAsset] = useState('USDT');
  const [fiat, setFiat] = useState('HKD');
  const [amount, setAmount] = useState('');
  const [cardId, setCardId] = useState('');
  const [addressId, setAddressId] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [acked, setAcked] = useState(false);
  const [error, setError] = useState('');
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
  const cards = bankCards.filter((c) => c.userId === currentUser.id
    && c.whitelistStatus === BANK_CARD_STATUS.VERIFIED
    && String(c.currency).toUpperCase() === fiat);
  const addresses = outboundAddressesOf(currentUser.id)
    .filter((a) => a.status === 'active' && a.whitelist?.[asset] === 'active');

  useEffect(() => {
    if (cards.length && !cards.some((c) => c.id === cardId)) setCardId(cards[0].id);
    if (!cards.length) setCardId('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiat, cards.length]);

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
  const unit = isCryptoIn ? asset : fiat;
  const receiveUnit = isCryptoIn ? fiat : asset;
  const available = isCryptoIn ? bal.available : cash;
  const canSubmit = quote.ok && !expired && (isCryptoIn ? !!cardId : !!addressId);

  const switchDir = (next) => {
    setDirection(next);
    setAmount('');
    setError('');
    setNonce((n) => n + 1);
  };

  const fillAll = () => {
    if (!available) return;
    setAmount(String(isCryptoIn ? Math.floor(available * 100) / 100 : available));
    setError('');
  };

  const submit = () => {
    setError('');
    if (!amount || Number(amount) <= 0) { setError(t('请输入有效金额')); return; }
    if (!quote.ok) { setError(t(quote.error)); return; }
    if (expired) { setError(t('报价已过期，请刷新后重试')); return; }
    if (isCryptoIn && !cardId) { setError(t('请选择已验证的收款银行卡')); return; }
    if (!isCryptoIn && !addressId) { setError(t('请选择已启用的提币地址')); return; }
    setAcked(false);
    setConfirmOpen(true);
  };

  const confirm = () => {
    if (!acked) return;
    const res = submitConversionOrder({ direction, asset, fiat, amount, cardId, addressId });
    if (!res.ok) {
      setConfirmOpen(false);
      setError(t(res.error));
      return;
    }
    setConfirmOpen(false);
    setToast?.(t('转换申请已提交，等待复核'));
    navigate('#convert-records');
  };

  const card = cards.find((c) => c.id === cardId);
  const address = addresses.find((a) => a.id === addressId);

  return (
    <div className="page crypto-page hb-app convert-page">
      <div className="subpage-sticky">
        <div className="page-header">
          <button className="back-btn" onClick={() => goBack('#crypto')} aria-label={t('返回')}><ArrowLeft size={20} /></button>
          <h1>{t('数币兑换')}</h1>
          <div className="page-header-actions">
            <button className="btn-icon" aria-label={t('转换记录')} onClick={() => navigate('#convert-records')}>
              <ArrowLeftRight size={18} />
            </button>
          </div>
        </div>
      </div>

      <div className="segmented-control convert-dirs">
        {DIRS.map((d) => (
          <button
            key={d.key}
            type="button"
            className={direction === d.key ? 'active' : ''}
            onClick={() => switchDir(d.key)}
          >
            {t(d.label)}
          </button>
        ))}
      </div>

      <div className="card convert-card">
        <div className="convert-chips">
          <span className="convert-chip-label">{t('资产')}</span>
          <div className="crypto-chips">
            {cryptoAssets.filter((a) => conversionConfig.assets.includes(a.code)).map((a) => (
              <button
                key={a.code}
                type="button"
                className={`crypto-chip-btn${a.code === asset ? ' active' : ''}`}
                onClick={() => { setAsset(a.code); setAmount(''); setError(''); setNonce((n) => n + 1); }}
              >
                {a.code}
              </button>
            ))}
          </div>
        </div>
        <div className="convert-chips">
          <span className="convert-chip-label">{t('法币')}</span>
          <div className="crypto-chips">
            {conversionConfig.fiats.map((f) => (
              <button
                key={f}
                type="button"
                className={`crypto-chip-btn${f === fiat ? ' active' : ''}`}
                onClick={() => { setFiat(f); setAmount(''); setError(''); setNonce((n) => n + 1); }}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="crypto-amount convert-amount">
          <div className="crypto-amount-head">
            <span>{isCryptoIn ? t('转换数量') : t('转换金额')}</span>
            <button type="button" onClick={fillAll}>{t('全部')}</button>
          </div>
          <div className="crypto-amount-row">
            <input
              className="crypto-amount-input"
              type="number"
              inputMode="decimal"
              aria-label={t('转换金额')}
              placeholder="0.00"
              value={amount}
              onChange={(e) => { setAmount(e.target.value); setError(''); }}
            />
            <span className="crypto-amount-unit">{unit}</span>
          </div>
          <p className="crypto-amount-hint">
            {t('可转')} {isCryptoIn ? fmtCrypto(available) : formatMoney(available)} {unit}
            {quote.ok ? ` · ${t('预计到账')} ${isCryptoIn ? formatMoney(quote.receive) : fmtCrypto(quote.receive)} ${receiveUnit}` : ''}
          </p>
        </div>

        {quote.ok ? (
          <div className={`convert-quote${expired ? ' is-expired' : ''}`}>
            <div className="convert-quote-head">
              <span>{t('报价')}</span>
              <span className={expired ? 'is-warn' : ''}>
                {expired ? t('已过期') : `${t('锁定')} ${remaining}s`}
              </span>
            </div>
            <div className="convert-line"><span>{t('参考汇率')}</span><b>1 {asset} = {quote.rate} {fiat}</b></div>
            <div className="convert-line"><span>{t('点差')} {quote.spreadPct}%</span><b>{t('有效汇率')} {quote.effectiveRate.toFixed(4)}</b></div>
            <div className="convert-line"><span>{t('转换手续费')} {quote.feePct}%</span><b>{quote.feeAmount.toFixed(2)} {quote.feeUnit}</b></div>
            <div className="convert-line"><span>{t('网络费')}</span><b>{quote.networkFee} {asset}</b></div>
            <div className="convert-line is-total"><span>{t('预计到账')}</span><b>{isCryptoIn ? formatMoney(quote.receive) : fmtCrypto(quote.receive)} {receiveUnit}</b></div>
            {expired ? (
              <button type="button" className="convert-refresh" onClick={() => { setNonce((n) => n + 1); setNowTick(Date.now()); }}>
                {t('刷新报价')}
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="convert-target">
          <div className="convert-target-head">
            <span>{isCryptoIn ? t('收款银行卡') : t('收款地址')}</span>
            <button type="button" onClick={() => navigate(isCryptoIn ? '#bank-cards' : '#crypto-addresses')}>
              {t('管理')}
            </button>
          </div>
          {isCryptoIn ? (
            cards.length ? cards.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`convert-target-row${cardId === c.id ? ' is-on' : ''}`}
                onClick={() => setCardId(c.id)}
              >
                <span className="convert-target-ico"><Landmark size={15} /></span>
                <span className="convert-target-main">
                  <strong>{c.bank}</strong>
                  <span>**** {String(c.cardNo).slice(-4)} · {c.currency}</span>
                </span>
                {cardId === c.id ? <Check size={15} className="convert-target-check" /> : null}
              </button>
            )) : (
              <button type="button" className="convert-empty" onClick={() => navigate('#bank-cards')}>
                {t('还没有已验证的银行卡')} · {t('去添加')}
              </button>
            )
          ) : (
            addresses.length ? addresses.map((a) => (
              <button
                key={a.id}
                type="button"
                className={`convert-target-row${addressId === a.id ? ' is-on' : ''}`}
                onClick={() => setAddressId(a.id)}
              >
                <span className="convert-target-ico"><Wallet size={15} /></span>
                <span className="convert-target-main">
                  <strong>{a.label}</strong>
                  <span>{a.address.slice(0, 8)}…{a.address.slice(-6)}</span>
                </span>
                {addressId === a.id ? <Check size={15} className="convert-target-check" /> : null}
              </button>
            )) : (
              <button type="button" className="convert-empty" onClick={() => navigate('#crypto-addresses')}>
                {t('还没有启用的提币地址')} · {t('去添加')}
              </button>
            )
          )}
        </div>

        {error ? <p className="form-error">{error}</p> : null}

        <button className="btn btn-primary btn-full" onClick={submit} disabled={!canSubmit}>
          {t('确认转换')}
        </button>
        <p className="crypto-submit-note">
          {t('提交后冻结对应资产，运营复核通过后执行；失败原路退回。')}
        </p>
      </div>

      {confirmOpen && quote.ok ? (
        <>
          <div className="sheet-mask" onClick={() => setConfirmOpen(false)} />
          <div className="sheet sheet-tall crypto-confirm-sheet">
            <div className="sheet-header">
              <h3>{t('确认转换')}</h3>
              <button className="btn-icon" onClick={() => setConfirmOpen(false)} aria-label={t('关闭')}>×</button>
            </div>

            <div className="crypto-confirm-amount">
              <strong>{isCryptoIn ? `${fmtCrypto(Number(amount))} ${asset}` : `${formatMoney(Number(amount))} ${fiat}`}</strong>
              <span>{t('预计到账')} {isCryptoIn ? `${formatMoney(quote.receive)} ${fiat}` : `${fmtCrypto(quote.receive)} ${asset}`}</span>
            </div>

            <div className="crypto-meta-list">
              <div className="crypto-meta-row"><span>{t('方向')}</span><strong>{isCryptoIn ? t('数币兑法币') : t('法币兑数币')}</strong></div>
              <div className="crypto-meta-row"><span>{t('有效汇率')}</span><strong>1 {asset} = {quote.effectiveRate.toFixed(4)} {fiat}</strong></div>
              <div className="crypto-meta-row"><span>{t('收款')}</span><strong>{isCryptoIn ? (card ? `${card.bank} · ****${String(card.cardNo).slice(-4)}` : '—') : (address ? address.label : '—')}</strong></div>
              <div className="crypto-meta-row"><span>{t('报价有效期')}</span><strong>{remaining}s</strong></div>
            </div>

            <label className="convert-ack">
              <input type="checkbox" checked={acked} onChange={(e) => setAcked(e.target.checked)} />
              <span>{t('我已核对金额、汇率、费用与收款信息，确认不可撤销')}</span>
            </label>

            <p className="crypto-hint is-warn">
              <AlertTriangle size={14} />
              <span>{t('转换执行后不可撤销；实际到账以运营成交回执为准。')}</span>
            </p>

            <button className="btn btn-primary btn-full" onClick={confirm} disabled={!acked || expired}>
              {t('确认提交')}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
