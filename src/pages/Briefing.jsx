import { ArrowLeft } from 'lucide-react';
import {
  getProjectPortfolio, getFundPortfolio, getProjectDividends,
  formatExactAmount, formatShares, getManagerForUser, currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 投后简报（2026-12-05）
//
// 叫「简报」不叫「季报」：现有种子没有期初快照，做「较上季 +X」只能靠编。
// 这一页只回答三件事——现在持有什么、收益从哪来、这段时间发生了什么，
// 全部由现有记录派生，日期标注「截至最新估值日」。
const DAY = 86400000;
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

export default function Briefing({ navigate, goBack }) {
  const { t } = useLang();
  const pp = getProjectPortfolio();
  const fp = getFundPortfolio();
  const manager = getManagerForUser(currentUser.id);

  // 最新估值日：取项目持仓 lastUpdated 的最大值
  const latest = pp.rows
    .map((h) => String(h.lastUpdated || '').slice(0, 10))
    .filter(Boolean)
    .sort()
    .pop() || '';

  const sourceRows = [
    { key: '项目市值变动', value: pp.value - pp.cost },
    { key: '已发放分红', value: pp.dividend },
    { key: '基金浮动盈亏', value: fp.pnlHKD },
  ];
  const totalPnl = sourceRows.reduce((s, r) => s + r.value, 0);

  // 本期事件：近 90 天且已发生（待发放的分红不进「本期发生」）
  const todayStr = new Date().toISOString().slice(0, 10);
  const since = `${daysAgo(90).toISOString().slice(0, 10)}`;
  const events = [];
  pp.rows.forEach((h) => {
    const d = String(h.lastUpdated || '').slice(0, 10);
    if (d >= since && d <= todayStr) {
      events.push({
        date: d,
        title: `${t('持仓估值更新')} · ${t(h.projectName) || h.projectName}`,
        sub: `${formatShares(h.shares)} · HK$ ${formatExactAmount(h.currentValue)}`,
      });
    }
  });
  getProjectDividends().forEach((d) => {
    const day = String(d.payDate).slice(0, 10);
    if (day >= since && day <= todayStr) {
      events.push({
        date: day,
        title: `${t('项目分红')} · ${t(d.projectName) || d.projectName}`,
        sub: `${d.status === 'paid' ? t('已发放') : t('待发放')} · HK$ ${formatExactAmount(d.amount)}`,
      });
    }
  });
  events.sort((a, b) => b.date.localeCompare(a.date));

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
                {t('投后简报')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <p className="hb-meta-line" style={{ marginTop: 0 }}>
            {latest ? `${t('数据截至')} ${latest}` : t('数据截至最新估值日')}
          </p>

          <div className="hb-svc-sum">
            <div className="hb-svc-sum-k">{t('持仓市值')}</div>
            <div className="hb-svc-sum-v">HK$ {formatExactAmount(pp.value)}</div>
            <div className="hb-svc-sum-s">
              {t('累计收益')} {totalPnl >= 0 ? '+' : '−'}
              {formatExactAmount(Math.abs(totalPnl))}
              {' · '}
              {t('投入成本')} {formatExactAmount(pp.cost)}
            </div>
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">{t('收益来源')}</div>
            {sourceRows.map((r) => (
              <div className="hb-kv" key={r.key}>
                <span style={{ textAlign: 'left' }}>{t(r.key)}</span>
                <span className={r.value < 0 ? 'hb-amount-neg' : 'hb-amount-pos'}>
                  {r.value < 0 ? '−' : '+'}HK$ {formatExactAmount(Math.abs(r.value))}
                </span>
              </div>
            ))}
            <div className="hb-kv" style={{ fontWeight: 700 }}>
              <span style={{ textAlign: 'left' }}>{t('合计')}</span>
              <span className={totalPnl < 0 ? 'hb-amount-neg' : 'hb-amount-pos'}>
                {totalPnl < 0 ? '−' : '+'}HK$ {formatExactAmount(Math.abs(totalPnl))}
              </span>
            </div>
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">
              {t('项目持仓')}
              <small>{pp.rows.length} {t('项')}</small>
            </div>
            {pp.rows.map((h) => (
              <button
                type="button"
                className="hb-task"
                key={h.id}
                onClick={() => navigate(`#holding/${h.projectId}`)}
              >
                <span className="hb-task-main">
                  <b>{t(h.projectName) || h.projectName}</b>
                  <span>{formatShares(h.shares)} · {t('成本')} HK$ {formatExactAmount(h.costBasis)}</span>
                </span>
                <span style={{ textAlign: 'right' }}>
                  <b style={{ fontSize: 'var(--hb-text-base)' }}>HK$ {formatExactAmount(h.currentValue)}</b>
                  <span className="hb-svc-date" style={{ display: 'block', marginTop: 2 }}>
                    {h.currentValue - h.costBasis + (h.dividendReceived || 0) >= 0 ? '+' : '−'}
                    {formatExactAmount(Math.abs(h.currentValue - h.costBasis + (h.dividendReceived || 0)))}
                  </span>
                </span>
                <span className="hb-task-go" aria-hidden="true">›</span>
              </button>
            ))}
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">
              {t('本期发生')}
              <small>{events.length} {t('项')}</small>
            </div>
            {events.length === 0 ? (
              <p className="hb-meta-line">{t('近 90 天暂无更新。')}</p>
            ) : events.map((e, i) => (
              <div className="hb-kv" key={`${e.date}-${i}`}>
                <span style={{ minWidth: 52, color: 'var(--hb-muted)' }}>{e.date.slice(5).replace('-', '/')}</span>
                <span style={{ flex: 1, textAlign: 'left' }}>
                  {e.title}
                  <br />
                  <small style={{ color: 'var(--hb-muted)' }}>{e.sub}</small>
                </span>
              </div>
            ))}
          </div>

          <div className="hb-svc-adv">
            <div className="hb-svc-adv-main">
              <div className="hb-svc-adv-k">{t('对简报有疑问？')}</div>
              <div className="hb-svc-adv-n">
                {manager ? `${manager.name} · ${t(manager.role || '专属客户经理')}` : t('专属客户经理')}
              </div>
            </div>
            <button type="button" className="hb-svc-adv-go" onClick={() => navigate('#advisor')}>
              {t('联系顾问')} ›
            </button>
          </div>

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('本简报仅为持仓信息的汇总，不构成投资建议或收益预测；估值以最新披露为准。')}
          </p>
        </div>
      </div>
    </div>
  );
}
