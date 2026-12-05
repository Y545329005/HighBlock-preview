import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  getPledgeQuota,
  getPledgeDraws,
  requestPledgeDraw,
  formatExactAmount,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbEmpty, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 质押额度（2026-12-05）
//
// 业务不开展阶段只做到「看到额度 → 提交意向 → 客户经理跟进」，不做真实授信、
// 放款与计息。页面上任何数字都是参考额度，必须与「不构成授信承诺」同屏。
export default function Pledge({ goBack }) {
  const { t } = useLang();
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const q = getPledgeQuota();
  const draws = getPledgeDraws();
  const refresh = () => setTick((n) => n + 1);

  const submit = () => {
    const res = requestPledgeDraw({ amount, note });
    if (!res.ok) { setErr(t(res.error === '超出可用额度' ? '超出可用额度' : '请输入有效金额')); return; }
    setOpen(false);
    setAmount('');
    setNote('');
    setErr('');
    refresh();
  };

  return (
    <div className="hb-app">
      <div className="hb-detailbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#asset')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('质押额度')}</span>
      </div>

      <div className="hb-page">
        <section className="hb-wl-hero">
          <span className="hb-wl-hero-k">{t('可用质押额度（HKD）')}</span>
          <strong className="hb-wl-hero-v">{formatExactAmount(q.available)}</strong>
          <div className="hb-wl-hero-split">
            <span>{t('抵押品市值')} <em>{formatExactAmount(q.collateral)}</em></span>
            <span>{t('质押率')} <em>{Math.round(q.ltv * 100)}%</em></span>
          </div>
        </section>

        <div className="hb-list">
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('总额度')}</span>
            <span className="hb-listrow-value">{formatExactAmount(q.quota)}</span>
          </div>
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('已申请')}</span>
            <span className="hb-listrow-value">{formatExactAmount(q.used)}</span>
          </div>
        </div>

        <div style={{ margin: 'var(--hb-s4) 0 var(--hb-s5)' }}>
          <HbButton block onClick={() => { setErr(''); setOpen(true); }}>{t('申请提款')}</HbButton>
        </div>

        <h2 className="hb-h2">{t('申请记录')}</h2>
        {draws.length === 0 ? (
          <HbEmpty title={t('还没有提款申请')} hint={t('提交后由客户经理与您确认额度与利率')} />
        ) : (
          <div className="hb-list">
            {draws.map((d) => (
              <div className="hb-listrow" key={d.id}>
                <span className="hb-listrow-label">
                  <span className="hb-listrow-title">{d.id}</span>
                  <span className="hb-listrow-sub">{d.at} · {t('待客户经理确认')}</span>
                </span>
                <span className="hb-listrow-value">HK${formatExactAmount(d.amount)}</span>
              </div>
            ))}
          </div>
        )}

        <p className="hb-small" style={{ marginTop: 'var(--hb-s5)' }}>
          {t('质押额度按项目持仓市值的 50% 估算，仅供参考，不构成授信承诺；实际额度、利率与追保安排以审批结果为准。')}
        </p>
      </div>

      <HbSheet open={open} title={t('申请提款')} onClose={() => setOpen(false)}>
        <p className="hb-p">
          {t('可用额度')} HK${formatExactAmount(q.available)}
        </p>
        <label className="hb-field">
          <span>{t('提款金额（HKD）')}</span>
          <input
            type="number"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
            aria-label={t('提款金额（HKD）')}
          />
        </label>
        <label className="hb-field">
          <span>{t('用途（可选）')}</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('例如：短期周转')}
          />
        </label>
        {err ? <p className="hb-wl-err">{err}</p> : null}
        <HbButton block onClick={submit}>{t('提交申请')}</HbButton>
        <p className="hb-small" style={{ marginTop: 'var(--hb-s3)' }}>
          {t('提交后不会立即放款，客户经理将与您确认条款。')}
        </p>
      </HbSheet>
    </div>
  );
}
