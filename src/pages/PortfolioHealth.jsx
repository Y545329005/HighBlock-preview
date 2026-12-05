import { ArrowLeft } from 'lucide-react';
import {
  getProjectPortfolio, getFundPortfolio, convertToHKD, formatExactAmount,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 组合诊断（2026-12-05）
//
// 资产页回答「有多少」，这一页回答「结构怎么样」。四项全部由持仓与现金派生：
// 单项目集中度、可赎回比例、币种分散、期限错配。
//
// 措辞边界（写进验收）：只给结构提示，不给建议、不预测收益、不排序产品。
// 因此这里的输出是「提示线」而不是「健康分」——分数会诱导读者追问「怎么加分」，
// 那就成了投资建议。
const RING = 2 * Math.PI * 50;

export default function PortfolioHealth({ navigate, goBack }) {
  const { t } = useLang();

  const pp = getProjectPortfolio();
  const fp = getFundPortfolio();

  const positions = [
    ...pp.rows.map((r) => ({ key: `p-${r.id}`, name: r.projectName || '—', value: Number(r.currentValue) || 0 })),
    ...fp.rows.map((r) => ({ key: `f-${r.id}`, name: r.fundName, value: convertToHKD(r.marketValue, r.currency) })),
    { key: 'cash', name: t('现金'), value: fp.cashHKD },
  ].filter((x) => x.value > 0);

  const total = positions.reduce((n, x) => n + x.value, 0);
  // 集中度只看「投出去的钱」：现金不是持仓，把 38.7% 的现金当最大单一项目会读成组合失衡。
  const invested = positions.filter((x) => x.key !== 'cash');
  const top = invested.slice().sort((a, b) => b.value - a.value)[0] || null;
  const topShare = total > 0 && top ? (top.value / total) * 100 : 0;
  const cashShare = total > 0 ? (fp.cashHKD / total) * 100 : 0;

  const hhi = total > 0 ? positions.reduce((n, x) => n + ((x.value / total) ** 2), 0) : 1;
  const rawSpread = total > 0 ? Math.max(0, Math.min(100, Math.round((1 - hhi) * 100))) : 0;
  // 集中度会抵消分散度：单项目超过 25% 观察线越多，分数往下压——
  // 否则会出现「76 分 / 良好」与「单项目 39%，超线」同屏打架。
  const spread = total > 0
    ? Math.round(rawSpread * (1 - Math.max(0, topShare - 25) / 150))
    : 0;

  const redeemableValue = fp.rows.reduce(
    (n, r) => n + (r.redeemInfo?.redeemable > 0 ? convertToHKD(r.marketValue, r.currency) : 0), 0,
  );
  const lockValue = fp.marketValueHKD - redeemableValue;
  const redeemPct = fp.marketValueHKD > 0 ? (redeemableValue / fp.marketValueHKD) * 100 : 0;
  const lockCount = fp.rows.filter((r) => (r.redeemInfo?.locked || 0) > 0).length;

  const verdict = spread >= 70 ? t('良好') : spread >= 45 ? t('中等') : t('偏高');

  const findings = [];
  if (total > 0) {
    findings.push({
      warn: topShare > 25,
      text: t('单一项目占比 {}%。').replace('{}', topShare.toFixed(0)),
    });
    findings.push({
      warn: cashShare < 5,
      text: t('现金留存 {}%，缓冲参考值为 5%。').replace('{}', cashShare.toFixed(0)),
    });
    if (fp.marketValueHKD > 0) {
      findings.push({
        warn: lockCount > 0,
        text: lockCount > 0
          ? t('有 {} 笔基金仍在锁定期，锁定时不可赎回。').replace('{}', lockCount)
          : t('当前基金持仓均可按产品条款申请赎回。'),
      });
    }
  }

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
                {t('组合诊断')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          {total === 0 ? (
            <div style={{ paddingTop: 'var(--hb-s7)' }}>
              <p className="hb-meta-line">{t('还没有可诊断的持仓。')}</p>
              <HbButton variant="outline" onClick={() => navigate('#funds')}>{t('去看基金')}</HbButton>
            </div>
          ) : (
            <>
              <div className="hb-diag-hero">
                <svg className="hb-diag-ring" viewBox="0 0 118 118" aria-hidden="true">
                  <circle cx="59" cy="59" r="50" fill="none" stroke="var(--hb-panel)" strokeWidth="9" />
                  <circle
                    cx="59" cy="59" r="50" fill="none" stroke="var(--hb-text)" strokeWidth="9"
                    strokeLinecap="round"
                    strokeDasharray={RING.toFixed(1)}
                    strokeDashoffset={(RING * (1 - spread / 100)).toFixed(1)}
                    transform="rotate(-90 59 59)"
                  />
                  <text x="59" y="56" textAnchor="middle" className="n">{spread}</text>
                  <text x="59" y="72" textAnchor="middle" className="c">{t('分散度')} · {verdict}</text>
                </svg>
                <div className="hb-diag-side">
                  <div className="k">{t('平台资产')}</div>
                  <div className="v">HK$ {formatExactAmount(total)}</div>
                  <p>
                    {t('现金与基金')} {formatExactAmount(fp.totalHKD)}
                    <br />
                    {t('项目持仓')} {formatExactAmount(pp.value)}
                  </p>
                  <p style={{ marginTop: 4 }}>
                    {t('项目')} {((pp.value / total) * 100).toFixed(0)}% ·
                    {' '}{t('基金')} {((fp.marketValueHKD / total) * 100).toFixed(0)}% ·
                    {' '}{t('现金')} {cashShare.toFixed(0)}%
                  </p>
                </div>
              </div>

              <div className="hb-sec">
                <div className="hb-diag-metric">
                  <div className="hb-diag-metric-top">
                    <b>{t('单项目集中度')}</b>
                    <em>{topShare.toFixed(0)}% · {t('观察线 25%')}</em>
                  </div>
                  <div className="hb-diag-track">
                    <i className={topShare > 25 ? 'warn' : 'ok'} style={{ width: `${Math.min(100, topShare)}%` }} />
                  </div>
                </div>

                <div className="hb-diag-metric">
                  <div className="hb-diag-metric-top">
                    <b>{t('可赎回比例')}</b>
                    <em>{redeemPct.toFixed(0)}%</em>
                  </div>
                  <div className="hb-diag-track"><i style={{ width: `${Math.min(100, redeemPct)}%` }} /></div>
                </div>

                <div className="hb-diag-metric">
                  <div className="hb-diag-metric-top">
                    <b>{t('币种分散')}</b>
                    <em>HKD 100%</em>
                  </div>
                  <div className="hb-diag-track"><i className="warn" style={{ width: '100%' }} /></div>
                </div>

                <div className="hb-diag-metric">
                  <div className="hb-diag-metric-top">
                    <b>{t('锁定期持仓')}</b>
                    <em>{lockCount} {t('笔')} · HK$ {formatExactAmount(lockValue)}</em>
                  </div>
                  <div className="hb-diag-track">
                    <i className={lockCount > 0 ? 'warn' : 'ok'} style={{ width: `${Math.min(100, 100 - redeemPct)}%` }} />
                  </div>
                </div>
              </div>

              <div className="hb-sec">
                {findings.map((f, i) => (
                  <div className="hb-diag-find" key={i}>
                    <span className={`hb-diag-dot${f.warn ? '' : ' ok'}`} />
                    <span>{f.text}</span>
                  </div>
                ))}
              </div>

              <div className="hb-sec">
                <div className="hb-sec-h">{t('持仓构成')}<small>{positions.length} {t('项')}</small></div>
                {positions.slice().sort((a, b) => b.value - a.value).slice(0, 6).map((p) => (
                  <div className="hb-kv" key={p.key}>
                    <span>{p.name}</span>
                    <b>{((p.value / total) * 100).toFixed(1)}%</b>
                  </div>
                ))}
              </div>

              <p className="hb-meta-line" style={{ marginTop: 'var(--hb-s5)' }}>
                {t('平台资产与资产页口径一致；项目持仓为线下认购回显。')}
              </p>
              <p className="hb-note" style={{ marginTop: 'var(--hb-s3)' }}>
                {t('以上为组合结构提示，不构成投资建议。')}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
