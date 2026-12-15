import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { funds, fundFeeRates, formatExactAmount } from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 投资计算器（2026-12-05）
//
// 费率散在招募书与基金详情里，读者要自己把「认购费 + 每年管理费」折成
// 「毛收益要多少才回本」。这一页只做四则运算，数据全部读产品条款：
// 认购费率、管理费率、业绩分成比例。
//
// 边界：不预测收益、不代入门槛假设（产品条款没有门槛字段就不编一个），
// 业绩分成只写比例与「按实际收益」，不估算金额。
const YEARS = [3, 5, 7];

export default function FeeCalculator({ goBack }) {
  const { t } = useLang();
  const list = funds.filter((f) => f.status === 'open' || f.status === 'closed');
  const [fundId, setFundId] = useState(list[0]?.id || '');
  const fmt = (v) => Number(v || 0).toLocaleString('en-US');
  const [amount, setAmount] = useState(fmt(list[0]?.minInvestment || 1000000));
  const [years, setYears] = useState(5);

  const fund = list.find((f) => f.id === fundId) || list[0];
  const mgmtPct = Number(fund?.economics?.managementFeePct) || 0;
  const perfPct = Number(fund?.economics?.performanceFeePct) || 0;
  const fees = fundFeeRates(fund);
  const subPct = Number(fees.subscribe) * 100;
  const redeemPct = Number(fees.redeem) * 100;

  // 输入框只收数字，显示时补千分位；空串时按 0 计，不把 NaN 带进算式。
  const amt = Number(String(amount).replace(/[^\d.]/g, '')) || 0;
  const subFee = amt * (subPct / 100);
  const net = amt - subFee;
  const mgmtFee = net * (mgmtPct / 100) * years;
  const breakeven = net > 0 ? ((amt + mgmtFee) / net - 1) * 100 : 0;
  const dragPct = amt > 0 ? ((subFee + mgmtFee) / amt) * 100 : 0;
  const subWidth = Math.min(100, subPct);
  const mgmtWidth = Math.min(100 - subWidth, (mgmtFee / (amt || 1)) * 100);

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#funds')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('投资计算器')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <p className="hb-meta-line">{t('按产品条款计算费用与回本门槛，不预测收益。')}</p>

          <div className="hb-calc-funds">
            {list.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`hb-docs-chip${fundId === f.id ? ' is-on' : ''}`}
                onClick={() => {
                  setFundId(f.id);
                  setAmount(fmt(f.minInvestment || 1000000));
                }}
              >
                {f.name}
              </button>
            ))}
          </div>

          <div className="hb-calc-field">
            <label>{t('认购金额')}（HKD）</label>
            <input
              type="text"
              inputMode="numeric"
              value={amount}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^\d]/g, '').slice(0, 12);
                setAmount(raw ? Number(raw).toLocaleString('en-US') : '');
              }}
              aria-label={t('认购金额')}
            />
          </div>

          <p className="hb-meta-line" style={{ margin: 'var(--hb-s3) 0 0' }}>{t('持有年限')}</p>
          <div className="hb-calc-seg">
            {YEARS.map((y) => (
              <button
                key={y}
                type="button"
                className={years === y ? 'is-on' : ''}
                onClick={() => setYears(y)}
              >
                {y} {t('年')}
              </button>
            ))}
          </div>

          <div className="hb-calc-fees">
            <div className="hb-calc-fee">
              <span>{t('认购费')} {subPct.toFixed(2)}%</span>
              <b>{subFee > 0 ? `− ${formatExactAmount(subFee)}` : '—'}</b>
            </div>
            <div className="hb-calc-fee">
              <span>{t('管理费')} {mgmtPct}% / {t('年')} × {years} {t('年')}</span>
              <b>− {formatExactAmount(mgmtFee)}</b>
            </div>
            <div className="hb-calc-fee">
              <span>{t('业绩分成')} {perfPct}%</span>
              <b>{t('按实际收益')}</b>
            </div>
            <div className="hb-calc-fee">
              <span>{t('赎回费')} {redeemPct.toFixed(2)}%</span>
              <b>{t('赎回时按条款计收')}</b>
            </div>
            <div className="hb-calc-fee total">
              <span>{t('回本门槛（不含业绩分成）')}</span>
              <b>+ {breakeven.toFixed(2)}%</b>
            </div>
          </div>

          <div className="hb-calc-drag" aria-hidden="true">
            <i className="a" style={{ width: `${subWidth}%` }} />
            <i className="b" style={{ width: `${mgmtWidth}%` }} />
          </div>
          <p className="hb-note">
            {t('两项费用合计占本金 {}%。').replace('{}', dragPct.toFixed(1))}
            {' '}{t('深蓝为认购费，金色为持有期管理费。')}
          </p>

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('按产品条款测算，不构成收益预测或投资建议。实际费用以基金文件为准。')}
          </p>
        </div>
      </div>
    </div>
  );
}
