import { useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import {
  mmfSweep,
  getMmfSweepQuote,
  hasAgreedMmfSweep,
  agreeMmfSweep,
  setMmfSweepEnabled,
  setMmfSweepThreshold,
  sweepToMmf,
  myMmfSweepOrders,
  formatMoney,
  formatShares,
  getPiStatusForUser,
  PI_STATUS,
  currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 闲置资金（2026-12-06）
//
// 一句话：把「可用现金 − 待缴款预留 − 保留金额」按 1,000 取整后自动买入货基。
// 这页是授权的控制台，不是第二个基金页：
//   · 上半页只回答「这次能扫多少、为什么是这个数」（逐项拆开，可当场验算）；
//   · 中间是开关与保留金额；
//   · 下半页是最近扫入，证明它真的执行过。
// 授权签署证据写 agreementRecords（type=mmf-sweep），开关与阈值写 mmfSweep——
// 关掉开关不删签署记录：「曾经授权过」本身是审计事实。
export default function IdleCash({ navigate, goBack }) {
  const { t } = useLang();
  const [, setTick] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [threshold, setThreshold] = useState(String(mmfSweep.threshold));
  const [note, setNote] = useState('');

  const q = getMmfSweepQuote();
  const orders = myMmfSweepOrders();
  const piOk = getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  const refresh = () => setTick((n) => n + 1);
  const agreedBefore = hasAgreedMmfSweep();

  const toggle = () => {
    setNote('');
    if (mmfSweep.enabled) {
      setMmfSweepEnabled(false);
      refresh();
      return;
    }
    if (!agreedBefore) {
      setSheetOpen(true);
      return;
    }
    setMmfSweepEnabled(true);
    refresh();
  };

  const signAndEnable = () => {
    if (!agreed) return;
    if (!agreedBefore) agreeMmfSweep();
    setMmfSweepEnabled(true);
    setSheetOpen(false);
    setAgreed(false);
    refresh();
  };

  const saveThreshold = () => {
    const digits = String(threshold).replace(/[^\d]/g, '');
    const res = setMmfSweepThreshold(digits || 0);
    if (res.ok) {
      setThreshold(String(mmfSweep.threshold));
      setNote(t('保留金额已更新'));
      refresh();
    }
  };

  const doSweep = () => {
    const res = sweepToMmf({ trigger: 'manual' });
    if (res.ok) {
      setNote(`${t('已扫入')} HK$ ${formatMoney(res.amount)}`);
      refresh();
      return;
    }
    setNote(t(res.error || '暂时无法扫入'));
  };

  return (
    <div className="hb-app">
      <div className="hb-detailbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#asset')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('闲置资金')}</span>
      </div>

      <div className="hb-page">
        <section className="hb-pfolio mmf-hero" aria-label={t('本次可扫入（HKD）')}>
          <div className="hb-pfolio-k">{t('本次可扫入（HKD）')}</div>
          <div className="hb-pfolio-v">{formatMoney(q.sweepable)}</div>
          <div className="hb-pfolio-cost">
            {t('按可用现金扣除待缴款与保留金额后，向下取整至 1,000')}
          </div>
        </section>

        <div className="hb-list mmf-lines">
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('可用现金')}</span>
            <span className="hb-listrow-value">{formatMoney(q.available)}</span>
          </div>
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('待缴款预留')}</span>
            <span className="hb-listrow-value">− {formatMoney(q.committed)}</span>
          </div>
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('保留金额')}</span>
            <span className="hb-listrow-value">− {formatMoney(q.threshold)}</span>
          </div>
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('起投门槛')}</span>
            <span className="hb-listrow-value">{formatMoney(q.min)}</span>
          </div>
        </div>

        {!piOk ? (
          <p className="hb-small mmf-hint">{t('需完成 PI 认证方可申购')}</p>
        ) : null}
        {q.belowMin ? (
          <p className="hb-small mmf-hint">{t('扣除后的金额低于起投门槛，本次不扫入')}</p>
        ) : null}

        <HbButton
          block
          disabled={q.sweepable <= 0 || !piOk}
          onClick={doSweep}
        >
          {t('立即扫入')}
        </HbButton>
        {note ? <p className="hb-small mmf-note">{note}</p> : null}

        <h2 className="hb-h2 mmf-h2">{t('自动申购')}</h2>
        <div className="mmf-card">
          <div className="mmf-switchrow">
            <div className="mmf-switchtext">
              <strong>{t('入金到账后自动扫入')}</strong>
              <span>
                {t('开启后，每笔入金确认到账时按上面的规则自动买入货币市场基金；可随时关闭。')}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={mmfSweep.enabled}
              aria-label={t('自动申购')}
              className={`mmf-switch${mmfSweep.enabled ? ' is-on' : ''}`}
              onClick={toggle}
            >
              <i aria-hidden="true" />
            </button>
          </div>
          <div className="mmf-threshold">
            <label htmlFor="mmf-threshold">{t('保留金额（HKD）')}</label>
            <div className="mmf-threshold-row">
              <span className="mmf-prefix">HK$</span>
              <input
                id="mmf-threshold"
                className="mmf-input"
                inputMode="numeric"
                value={threshold}
                onChange={(e) => setThreshold(e.target.value.replace(/[^\d]/g, ''))}
                onBlur={saveThreshold}
                aria-label={t('保留金额（HKD）')}
              />
              <button type="button" className="mmf-save" onClick={saveThreshold}>{t('保存')}</button>
            </div>
            <p className="hb-small">
              {t('保留金额不会被扫入；待缴款预留按待确权订单金额自动计算。')}
            </p>
          </div>
        </div>

        {q.fund ? (
          <button type="button" className="mmf-product" onClick={() => navigate(`#fund/${q.fund.id}`)}>
            <span>
              <b>{t(q.fund.name)}</b>
              <span className="mmf-product-meta">
                {t('货币市场')} · {t(q.fund.riskLevel)} · {t('T+0 申购与赎回')}
              </span>
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ) : null}

        <h2 className="hb-h2 mmf-h2">{t('最近扫入')}</h2>
        {orders.length === 0 ? (
          <p className="hb-small">{t('开启后，扫入记录会出现在这里')}</p>
        ) : (
          <div className="hb-list mmf-lines">
            {orders.slice(0, 8).map((o) => (
              <div className="hb-listrow" key={o.id}>
                <span className="hb-listrow-label">
                  {String(o.createdAt).slice(5, 10)}
                  <span className="hb-listrow-sub">
                    {formatShares(o.shares || 0)} {t('份')} · {t('确认后计入')}
                  </span>
                </span>
                <span className="hb-listrow-value">HK$ {formatMoney(o.amount)}</span>
              </div>
            ))}
          </div>
        )}

        <p className="hb-small mmf-foot">
          {t('货基收益按净值体现，不另计利息；产品不保证本金与收益。自动申购不改变总资产，只是把现金换成基金份额。')}
        </p>
      </div>

      <HbSheet open={sheetOpen} title={t('自动申购授权')} onClose={() => setSheetOpen(false)}>
        <div className="mmf-terms">
          <ul>
            <li>{t('授权范围仅限货币市场基金，只使用可用现金，不涉及持仓与项目份额。')}</li>
            <li>{t('保留金额与待缴款预留不会被扫入，每次扫入前按当时余额重新计算。')}</li>
            <li>{t('可随时关闭；关闭后不再自动扫入，已买入的份额需自行赎回。')}</li>
            <li>{t('货基申购与赎回均为 T+0 确认，收益按净值体现，不保证本金与收益。')}</li>
          </ul>
          <label className="mmf-check">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>{t('我已阅读并同意上述授权')}</span>
          </label>
          <HbButton block disabled={!agreed} onClick={signAndEnable}>
            {t('签署并开启')}
          </HbButton>
        </div>
      </HbSheet>
    </div>
  );
}
