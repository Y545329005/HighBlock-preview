import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { getWealthSummary, getFundPortfolio, formatExactAmount } from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 财富规划（2026-12-05）
//
// 一页两档，共用一件事：把「平台资产」放进时间轴里算。
//   目标档 = 到某个时点还差多少、每月要补多少
//   压力档 = 市场跌一档之后还剩多少、现金能撑多久
//
// 边界：假设年化是演示参数，不是收益预测；结果只做测算，不推荐产品。
const GOALS = [
  { key: '教育金', amount: 3000 },
  { key: '退休', amount: 8000 },
  { key: '置业', amount: 5000 },
  { key: '传承', amount: 15000 },
];
const RATES = [
  { key: '保守', v: 3 },
  { key: '中性', v: 5 },
  { key: '乐观', v: 7 },
];
const YEARS = [5, 10, 20];
const DROPS = [20, 30, 40];
// 压力档的月支出假设（演示值）：只用来把现金换算成「能撑几个月」
const MONTHLY_SPEND = 150000;

export default function Planning({ navigate, goBack }) {
  const { t } = useLang();
  const [tab, setTab] = useState('goal');
  const [goalKey, setGoalKey] = useState('退休');
  const [amountWan, setAmountWan] = useState(8000);
  const [years, setYears] = useState(10);
  const [rateKey, setRateKey] = useState('中性');
  const [drop, setDrop] = useState(20);

  const wealth = getWealthSummary();
  const fp = getFundPortfolio();
  const platform = wealth.platformHKD;

  const goal = useMemo(() => {
    const target = Math.max(0, Number(amountWan) || 0) * 10000;
    const rate = (RATES.find((x) => x.key === rateKey)?.v || 0) / 100;
    const projected = platform * Math.pow(1 + rate, years);
    const gap = Math.max(0, target - projected);
    const months = Math.max(1, years * 12);
    // 缺口为 0 时给「按假设约几年达成」，让「已覆盖」也是一个信息而不是一句空话
    let reachYears = null;
    if (gap <= 0 && target > 0 && platform > 0 && rate > 0) {
      reachYears = Math.log(target / platform) / Math.log(1 + rate);
      if (!Number.isFinite(reachYears) || reachYears < 0) reachYears = null;
    }
    return { target, projected, gap, monthly: gap / months, reachYears };
  }, [amountWan, rateKey, years, platform]);

  const stressAfter = platform * (1 - drop / 100);
  const coverMonths = fp.availableHKD / MONTHLY_SPEND;

  const pickGoal = (g) => {
    setGoalKey(g.key);
    setAmountWan(g.amount);
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#services')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('财富规划')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-docs-filter" style={{ marginTop: 0 }}>
            <button
              type="button"
              className={`hb-docs-chip${tab === 'goal' ? ' is-on' : ''}`}
              onClick={() => setTab('goal')}
            >{t('目标规划')}</button>
            <button
              type="button"
              className={`hb-docs-chip${tab === 'stress' ? ' is-on' : ''}`}
              onClick={() => setTab('stress')}
            >{t('压力测试')}</button>
          </div>

          {tab === 'goal' ? (
            <>
              <div className="hb-svc-sum">
                <div className="hb-svc-sum-k">{t('到期缺口')}</div>
                <div className="hb-svc-sum-v">
                  {goal.gap > 0 ? `HK$ ${formatExactAmount(goal.gap)}` : t('按当前假设已可覆盖')}
                </div>
                <div className="hb-svc-sum-s">
                  {goal.gap > 0
                    ? `${t('每月约需投入')} HK$ ${formatExactAmount(goal.monthly)}`
                    : (goal.reachYears != null
                      ? `${t('按假设约')} ${goal.reachYears.toFixed(1)} ${t('年可达成')}`
                      : t('无需额外投入'))}
                </div>
              </div>

              <div className="hb-sec">
                <div className="hb-sec-h">{t('目标')}</div>
                <div className="hb-docs-filter" style={{ margin: '0 0 4px' }}>
                  {GOALS.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      className={`hb-docs-chip${goalKey === g.key ? ' is-on' : ''}`}
                      onClick={() => pickGoal(g)}
                    >{t(g.key)}</button>
                  ))}
                </div>
                <label className="hb-field" style={{ marginTop: 'var(--hb-s3)' }}>
                  <span>{t('目标金额（万）')}</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    value={amountWan}
                    onChange={(e) => setAmountWan(e.target.value)}
                  />
                </label>
                <div className="hb-docs-filter" style={{ margin: 'var(--hb-s3) 0 0' }}>
                  {YEARS.map((y) => (
                    <button
                      key={y}
                      type="button"
                      className={`hb-docs-chip${years === y ? ' is-on' : ''}`}
                      onClick={() => setYears(y)}
                    >{y} {t('年')}</button>
                  ))}
                </div>
                <div className="hb-docs-filter" style={{ margin: 'var(--hb-s2) 0 0' }}>
                  {RATES.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      className={`hb-docs-chip${rateKey === r.key ? ' is-on' : ''}`}
                      onClick={() => setRateKey(r.key)}
                    >{t(r.key)} {r.v}%</button>
                  ))}
                </div>
              </div>

              <div className="hb-sec">
                <div className="hb-sec-h">{t('测算')}</div>
                <div className="hb-kv">
                  <span style={{ textAlign: 'left' }}>{t('目标金额')}</span>
                  <span>HK$ {formatExactAmount(goal.target)}</span>
                </div>
                <div className="hb-kv">
                  <span style={{ textAlign: 'left' }}>{t('按假设可积累')}</span>
                  <span>HK$ {formatExactAmount(goal.projected)}</span>
                </div>
                <div className="hb-kv" style={{ fontWeight: 700 }}>
                  <span style={{ textAlign: 'left' }}>{t('缺口')}</span>
                  <span className={goal.gap > 0 ? 'hb-amount-neg' : 'hb-amount-pos'}>
                    HK$ {formatExactAmount(goal.gap)}
                  </span>
                </div>
                <p className="hb-note" style={{ marginTop: 'var(--hb-s3)' }}>
                  {t('按每年')} {RATES.find((x) => x.key === rateKey)?.v || 0}%{' '}
                  {t('的假设增长测算，仅为情景假设，不构成收益预测；实际结果可能高于或低于该假设。')}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="hb-svc-sum">
                <div className="hb-svc-sum-k">{t('压力后平台资产')}</div>
                <div className="hb-svc-sum-v">HK$ {formatExactAmount(stressAfter)}</div>
                <div className="hb-svc-sum-s">
                  {t('较当前')} −HK$ {formatExactAmount(platform - stressAfter)}
                </div>
              </div>

              <div className="hb-sec">
                <div className="hb-sec-h">{t('市场下跌')}</div>
                <div className="hb-docs-filter" style={{ margin: '0 0 4px' }}>
                  {DROPS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={`hb-docs-chip${drop === d ? ' is-on' : ''}`}
                      onClick={() => setDrop(d)}
                    >−{d}%</button>
                  ))}
                </div>
                <div className="hb-kv">
                  <span style={{ textAlign: 'left' }}>{t('当前平台资产')}</span>
                  <span>HK$ {formatExactAmount(platform)}</span>
                </div>
                <div className="hb-kv">
                  <span style={{ textAlign: 'left' }}>{t('压力后')}</span>
                  <span>HK$ {formatExactAmount(stressAfter)}</span>
                </div>
                <div className="hb-kv">
                  <span style={{ textAlign: 'left' }}>{t('现金仍可覆盖')}</span>
                  <span>{coverMonths.toFixed(1)} {t('个月日常开支')}</span>
                </div>
                <p className="hb-note" style={{ marginTop: 'var(--hb-s3)' }}>
                  {t('下跌幅度为情景假设；现金覆盖按每月')} HK$ {formatExactAmount(MONTHLY_SPEND)}{' '}
                  {t('的日常开支估算，不代表实际支出。')}
                </p>
              </div>
            </>
          )}

          <div className="hb-svc-adv">
            <div className="hb-svc-adv-main">
              <div className="hb-svc-adv-k">{t('想聊聊这个测算？')}</div>
              <div className="hb-svc-adv-n">{t('客户经理可以帮您核对假设')}</div>
            </div>
            <button type="button" className="hb-svc-adv-go" onClick={() => navigate('#advisor')}>
              {t('联系顾问')} ›
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
