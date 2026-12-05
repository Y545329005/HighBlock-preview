import { useState } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import {
  getWealthSummary,
  addExternalAsset,
  removeExternalAsset,
  formatExactAmount,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbEmpty, HbPill, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 全景财富（2026-12-05）
//
// 与资产页的分工：资产页回答「平台内有多少钱」，这一页回答「你一共有多少钱、
// 多久能调动」。外部资产由用户自行填报，只读聚合、不核验、不进交易可用余额。
// 分层的恒等式：T+0 + 30 天 + 锁定期 = 总资产（平台内 + 外部自报）。
const TYPE_KEYS = [
  { key: 'bank', label: '银行' },
  { key: 'securities', label: '证券' },
  { key: 'insurance', label: '保险' },
  { key: 'property', label: '物业' },
  { key: 'other', label: '其他' },
];
const LIQ_KEYS = [
  { key: 't0', label: '立即可用' },
  { key: 't30', label: '30 天内' },
  { key: 'locked', label: '锁定期' },
];

export default function WealthOverview({ goBack }) {
  const { t } = useLang();
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({
    name: '', type: 'bank', currency: 'HKD', value: '', liquidity: 't0', note: '',
  });
  const w = getWealthSummary();
  const pct = (v) => (w.totalHKD > 0 ? Math.max(2, Math.round((v / w.totalHKD) * 100)) : 0);
  const refresh = () => setTick((n) => n + 1);

  const submit = () => {
    const res = addExternalAsset({
      name: form.name,
      type: form.type,
      currency: form.currency,
      value: form.value,
      liquidity: form.liquidity,
      note: form.note,
    });
    if (!res.ok) { setErr(t(res.error === '请填写资产名称' ? '请填写资产名称' : '请填写有效金额')); return; }
    setOpen(false);
    setErr('');
    setForm({ name: '', type: 'bank', currency: 'HKD', value: '', liquidity: 't0', note: '' });
    refresh();
  };

  return (
    <div className="hb-app">
      <div className="hb-detailbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#asset')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('全景财富')}</span>
      </div>

      <div className="hb-page">
        <section className="hb-wl-hero">
          <span className="hb-wl-hero-k">{t('全景资产（折合 HKD）')}</span>
          <strong className="hb-wl-hero-v">{formatExactAmount(w.totalHKD)}</strong>
          <div className="hb-wl-hero-split">
            <span>{t('平台资产')} <em>{formatExactAmount(w.platformHKD)}</em></span>
            <span>{t('外部自报')} <em>{formatExactAmount(w.externalHKD)}</em></span>
          </div>
        </section>

        <h2 className="hb-h2">{t('流动性阶梯')}</h2>
        <div className="hb-wl-ladder">
          {LIQ_KEYS.map((x) => (
            <div key={x.key} className="hb-wl-seg">
              <div className="hb-wl-seg-track">
                <span className={`hb-wl-seg-fill hb-wl-seg-fill--${x.key}`} style={{ width: `${pct(w.ladder[x.key])}%` }} />
              </div>
              <div className="hb-wl-seg-row">
                <span>{t(x.label)}</span>
                <strong>{formatExactAmount(w.ladder[x.key])}</strong>
              </div>
            </div>
          ))}
        </div>

        <h2 className="hb-h2">{t('平台资产构成')}</h2>
        <div className="hb-list">
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('可用现金')}</span>
            <span className="hb-listrow-value">{formatExactAmount(w.cashHKD)}</span>
          </div>
          {w.frozenHKD > 0 ? (
            <div className="hb-listrow">
              <span className="hb-listrow-label">{t('冻结中')}</span>
              <span className="hb-listrow-value">{formatExactAmount(w.frozenHKD)}</span>
            </div>
          ) : null}
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('基金持仓')}</span>
            <span className="hb-listrow-value">{formatExactAmount(w.fundHKD)}</span>
          </div>
          <div className="hb-listrow">
            <span className="hb-listrow-label">{t('项目持仓')}</span>
            <span className="hb-listrow-value">{formatExactAmount(w.projectHKD)}</span>
          </div>
        </div>

        <h2 className="hb-h2">{t('外部资产')}</h2>
        {w.externalList.length === 0 ? (
          <HbEmpty title={t('还没有外部资产')} hint={t('加入银行、证券、保险或物业，才能看到完整的资产负债表')} />
        ) : (
          <div className="hb-list">
            {w.externalList.map((a) => (
              <div className="hb-listrow hb-wl-ext" key={a.id}>
                <span className="hb-listrow-label">
                  <span className="hb-listrow-title">{a.name}</span>
                  <span className="hb-listrow-sub">
                    {t((TYPE_KEYS.find((x) => x.key === a.type) || TYPE_KEYS[4]).label)}
                    {' · '}
                    {t((LIQ_KEYS.find((x) => x.key === a.liquidity) || LIQ_KEYS[0]).label)}
                    {a.note ? ` · ${a.note}` : ''}
                  </span>
                </span>
                <span className="hb-listrow-value">
                  {a.currency === 'USD' ? '$' : 'HK$'}{formatExactAmount(a.value)}
                </span>
                <button
                  type="button"
                  className="hb-wl-del"
                  aria-label={t('删除')}
                  onClick={() => { removeExternalAsset(a.id); refresh(); }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div style={{ margin: 'var(--hb-s4) 0 var(--hb-s5)' }}>
          <HbButton block variant="outline" onClick={() => { setErr(''); setOpen(true); }}>
            <Plus size={15} /> {t('添加外部资产')}
          </HbButton>
        </div>

        <p className="hb-small">
          {t('外部资产由您自行填报，平台不核验、不托管，也不计入交易可用余额；分层口径为「多久能调动」，仅供参考。')}
        </p>
      </div>

      <HbSheet open={open} title={t('添加外部资产')} onClose={() => setOpen(false)}>
        <label className="hb-field">
          <span>{t('资产名称')}</span>
          <input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder={t('例如：汇丰银行储蓄')}
          />
        </label>

        <div className="hb-field">
          <span>{t('资产类型')}</span>
          <div className="hb-wl-chips">
            {TYPE_KEYS.map((x) => (
              <button
                key={x.key}
                type="button"
                className={`hb-wl-chip${form.type === x.key ? ' is-on' : ''}`}
                onClick={() => setForm({ ...form, type: x.key })}
              >
                {t(x.label)}
              </button>
            ))}
          </div>
        </div>

        <div className="hb-field">
          <span>{t('币种')}</span>
          <div className="hb-wl-chips">
            {['HKD', 'USD'].map((c) => (
              <button
                key={c}
                type="button"
                className={`hb-wl-chip${form.currency === c ? ' is-on' : ''}`}
                onClick={() => setForm({ ...form, currency: c })}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="hb-field">
          <span>{t('金额')}</span>
          <div className="hb-wl-amt">
            <input
              type="number"
              inputMode="decimal"
              value={form.value}
              onChange={(e) => setForm({ ...form, value: e.target.value })}
              placeholder="0"
              aria-label={t('金额')}
            />
          </div>
        </div>

        <div className="hb-field">
          <span>{t('流动性')}</span>
          <div className="hb-wl-chips">
            {LIQ_KEYS.map((x) => (
              <button
                key={x.key}
                type="button"
                className={`hb-wl-chip${form.liquidity === x.key ? ' is-on' : ''}`}
                onClick={() => setForm({ ...form, liquidity: x.key })}
              >
                {t(x.label)}
              </button>
            ))}
          </div>
        </div>

        <label className="hb-field">
          <span>{t('备注（可选）')}</span>
          <input
            value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })}
            placeholder={t('例如：2029 年到期')}
          />
        </label>

        {err ? <p className="hb-wl-err">{err}</p> : null}
        <HbButton block onClick={submit}>{t('保存')}</HbButton>
      </HbSheet>
    </div>
  );
}
