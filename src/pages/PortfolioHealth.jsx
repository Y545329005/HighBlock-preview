import { ArrowLeft } from 'lucide-react';
import {
  getProjectPortfolio, getFundPortfolio, getLiveProjectById, projectTitle,
  convertToHKD, formatExactAmount, roundToMinor,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';
// 组合结构（2026-12-05）
//
// 财富页回答「有多少」，这一页回答「结构怎么样」。口径与财富页一致：
// 只看持仓（项目 + 基金），现金全部归资金页——现金混进来会把 53% 的
// 单基金集中度稀释成 26%，同一个数字读出三种口径。
//
// 措辞边界（写进验收）：只给结构提示，不给建议、不预测收益、不排序产品。
// 因此这里的输出是「结构指标」而不是「健康分」——分数会诱导读者追问
// 「怎么加分」，那就成了投资建议。
const RING = 2 * Math.PI * 50;
export default function PortfolioHealth({ navigate, goBack }) {
  const { t, lang } = useLang();
  const pp = getProjectPortfolio();
  const fp = getFundPortfolio();
  const positions = [
    ...pp.rows.map((r) => {
      const project = getLiveProjectById(r.projectId);
      return {
        key: `p-${r.id}`,
        name: project ? projectTitle(project, lang) : (r.projectName || '—'),
        value: Number(r.currentValue) || 0,
      };
    }),
    ...fp.rows.map((r) => ({
      key: `f-${r.id}`,
      name: t(r.fundName),
      value: convertToHKD(r.marketValue, r.currency),
    })),
  ].filter((x) => x.value > 0);
  const total = positions.reduce((n, x) => n + x.value, 0);
  const top = positions.slice().sort((a, b) => b.value - a.value)[0] || null;
  const topShare = total > 0 && top ? (top.value / total) * 100 : 0;
  const hhi = total > 0 ? positions.reduce((n, x) => n + ((x.value / total) ** 2), 0) : 1;
  const rawSpread = total > 0 ? Math.max(0, Math.min(100, Math.round((1 - hhi) * 100))) : 0;
  // 集中度会抵消分散度：单一持仓超过 25% 观察线越多，分数往下压——
  // 否则会出现「76 分 / 良好」与「单一持仓 53%，超线」同屏打架。
  const spread = total > 0
    ? Math.round(rawSpread * (1 - Math.max(0, topShare - 25) / 150))
    : 0;
  // 可赎回/锁定都按「份额 × 净值」算：只要有一只可赎就把整只基金市值算进去，
  // 部分解锁的持仓会被高估（2026-12-05 修正）。
  const redeemableValue = fp.rows.reduce(
    (n, r) => n + convertToHKD(roundToMinor((r.redeemInfo?.redeemable || 0) * r.nav, r.currency), r.currency), 0,
  );
  const lockedValue = fp.rows.reduce(
    (n, r) => n + convertToHKD(roundToMinor((r.redeemInfo?.locked || 0) * r.nav, r.currency), r.currency), 0,
  );
  const redeemPct = total > 0 ? (redeemableValue / total) * 100 : 0;
  const lockCount = fp.rows.filter((r) => (r.redeemInfo?.locked || 0) > 0).length;
  const projectPct = total > 0 ? Math.round((pp.value / total) * 100) : 0;
  const fundPct = total > 0 ? 100 - projectPct : 0;
  const verdict = spread >= 70 ? t('良好') : spread >= 45 ? t('中等') : t('偏高');
  const findings = [];
  if (total > 0) {
    findings.push({
      warn: topShare > 25,
      text: t('单一持仓占比 {}%。').replace('{}', topShare.toFixed(0)),
    });
    if (fp.marketValueHKD > 0) {
      findings.push({
        warn: lockCount > 0,
        text: lockCount > 0
          ? t('有 {} 笔基金仍在锁定期，锁定期内不可赎回。').replace('{}', lockCount)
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
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('组合结构')}
              </h1>
            </div>
          </div>
        </div>
        <div className="hb-body">
          {total === 0 ? (
            <div style={{ paddingTop: 'var(--hb-s7)' }}>
              <p className="hb-meta-line">{t('还没有持仓')}</p>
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
                  <div className="k">{t('持仓市值（HKD）')}</div>
                  <div className="v">HK$ {formatExactAmount(total)}</div>
                  <p>
                    {t('项目持仓')} {formatExactAmount(pp.value)}
                    <br />
                    {t('基金持仓')} {formatExactAmount(fp.marketValueHKD)}
                  </p>
                  <p style={{ marginTop: 4 }}>
                    {t('项目')} {projectPct}% · {t('基金')} {fundPct}%
                  </p>
                </div>
              </div>
              <div className="hb-sec">
                <div className="hb-diag-metric">
                  <div className="hb-diag-metric-top">
                    <b>{t('单一持仓集中度')}</b>
                    <em>{topShare.toFixed(0)}% · {t('观察线 25%')}</em>
                  </div>
                  <div className="hb-diag-track">
                    <i className={topShare > 25 ? 'warn' : ''} style={{ width: `${Math.min(100, topShare)}%` }} />
                    <span className="hb-diag-mark" style={{ left: '25%' }} aria-hidden="true" />
                  </div>
                </div>
                <div className="hb-diag-facts">
                  <div>
                    <span>{t('可赎回比例')}</span>
                    <b>{redeemPct.toFixed(0)}% · HK$ {formatExactAmount(redeemableValue)}</b>
                  </div>
                  <div>
                    <span>{t('锁定期持仓')}</span>
                    <b>{lockCount === 1 ? t('1 笔') : `${lockCount} ${t('笔')}`} · HK$ {formatExactAmount(lockedValue)}</b>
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
              <div className="hb-sec hb-diag-compo">
                <div className="hb-sec-h">{t('持仓构成')}<small>{positions.length} {t('项')}</small></div>
                {positions.slice().sort((a, b) => b.value - a.value).slice(0, 8).map((p) => (
                  <div className="hb-kv" key={p.key}>
                    <span>{p.name}</span>
                    <b>{((p.value / total) * 100).toFixed(2)}%</b>
                  </div>
                ))}
              </div>
              <p className="hb-meta-line" style={{ marginTop: 'var(--hb-s5)' }}>
                {t('持仓市值与财富页口径一致；项目持仓按线下退出处理。')}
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
