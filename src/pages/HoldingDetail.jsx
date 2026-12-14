import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  getProjectPortfolio, getLiveProjectById, projectTitle, contentText,
  getProjectDividends, getMyExitProgress, exitEvents, confirmExitEvent,
  formatExactAmount, formatShares,
} from '../mock/data';
import { updatesForProject } from '../mock/projectUpdates';
import { useLang } from '../i18n';
import { HbButton, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 持仓详情（2026-12-05）
//
// 补的是一个真实断点：投资页的持仓行原先点「档案 ›」落到项目营销页，
// 用户看不到「我在这家投了多少、现在值多少、分过多少红」。这一页把持仓事实、
// 里程碑与档案入口收在一起；项目档案降为次级入口。
//
// 时间线三类来源：运营条目（mock/projectUpdates）、分红记录、估值日。
const TYPE_LABEL = {
  business: '业务进展',
  product: '产品进展',
  listing: '上市计划',
  dividend: '分红发放',
  valuation: '估值更新',
};

export default function HoldingDetail({ id, navigate, goBack, setToast }) {
  const { t, lang } = useLang();
  const [, setTick] = useState(0);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const pf = getProjectPortfolio();
  const holding = pf.rows.find((r) => r.projectId === id);
  const project = getLiveProjectById(id);
  // 已退出：持仓在完成分配时被移除，此时空态要说清「钱去哪了」，不能只显示「没有找到」
  const exited = !holding && exitEvents.some((e) => e.projectId === id && e.status === 'completed');

  if (!holding) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('持仓详情')}
              </h1>
            </div>
          </div>
          <p className="hb-meta-line">
            {exited ? t('这笔持仓已退出，回款见资金明细。') : t('没有找到这笔持仓。')}
          </p>
          {exited ? (
            <HbButton variant="outline" block onClick={() => navigate('#transactions')}>{t('查看资金明细')}</HbButton>
          ) : (
            <HbButton variant="outline" onClick={() => navigate('#invest')}>{t('返回我的投资')}</HbButton>
          )}
        </div>
      </div>
    );
  }

  const name = project ? projectTitle(project, lang) : holding.projectName;
  const cost = Number(holding.costBasis) || 0;
  const value = Number(holding.currentValue) || 0;
  const dividend = Number(holding.dividendReceived) || 0;
  // 累计收益 = 未实现 + 已实现（分红）：与投资页 hero 同口径，避免同一持仓两处收益对不上。
  const pnl = value - cost + dividend;
  const pct = cost > 0 ? (pnl / cost) * 100 : 0;
  const sign = (n) => (n > 0 ? '+' : n < 0 ? '-' : '');

  const dividends = getProjectDividends().filter((d) => d.projectId === id);
  const updates = updatesForProject(id);
  // 退出进度（2026-12-05）：从财富页移入——退出是这笔持仓的过程记录，不是列表页的事实。
  const exitEvent = getMyExitProgress().find((e) => e.projectId === id);
  // 步骤与数据层状态值必须同名：状态机是 announced → paying → completed（原写 'confirmed'，
  // 第二步永远不亮）
  const exitStep = exitEvent
    ? (exitEvent.status === 'completed' ? 3 : exitEvent.status === 'paying' ? 2 : 1)
    : 0;
  const handleConfirmExit = () => {
    if (!exitEvent) return;
    const res = confirmExitEvent(exitEvent.id);
    setConfirmOpen(false);
    if (!res.ok) {
      setToast?.(t(res.error === '收款明细已确认，等待平台打款' ? '收款明细已确认，等待平台打款' : '操作失败，请刷新后重试'));
      return;
    }
    setToast?.(t('已确认收款明细，等待平台打款'));
    setTick((n) => n + 1);
  };

  const entries = [
    ...updates.map((u) => ({
      date: u.date,
      type: u.type,
      title: contentText(u.title, lang),
      body: contentText(u.body, lang),
    })),
    ...dividends.map((d) => ({
      date: d.payDate,
      type: 'dividend',
      // 分配通知单的入口挂在这一行（2026-12-05）：专职服务页下线后，
      // 单据要从「这笔分红」进，而不是从服务台账进。
      link: `#distribution/${d.id}`,
      title: t('分红'),
      body: `HK$ ${formatExactAmount(d.amount)} · ${t(d.status === 'paid' ? '已发放' : '待发放')}`,
    })),
    {
      date: holding.lastUpdated,
      type: 'valuation',
      title: t('估值更新'),
      body: `${t('持仓市值')} HK$ ${formatExactAmount(value)}`,
    },
  ]
    .filter((e) => e.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));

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
                {t('持仓详情')}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{formatShares(holding.shares)} {t('份')}</span>
          </div>
        </div>

        <div className="hb-body">
          <p className="hb-eyebrow hb-eyebrow--gold">{t('项目持仓')}</p>
          <h2 className="hb-subtitle" style={{ marginBottom: 'var(--hb-s3)' }}>{name}</h2>

          <section className="hb-pfolio" aria-label={t('持仓市值')}>
            <div className="hb-pfolio-k">{t('持仓市值')}</div>
            <div className="hb-pfolio-v">{formatExactAmount(value)}</div>
            <div className="hb-pfolio-pnl">
              <strong className={pnl < 0 ? 'hb-amount-neg' : 'hb-amount-pos'}>
                {sign(pnl)}{formatExactAmount(Math.abs(pnl))}
              </strong>
              <span>{t('累计收益')} · {sign(pct)}{Math.abs(pct).toFixed(2)}%</span>
            </div>
            <div className="hb-pfolio-cost">
              {t('投入成本')} <em>{formatExactAmount(cost)}</em>
            </div>
          </section>

          <div className="hb-sec">
            <div className="hb-kv"><span>{t('持有份额')}</span><b>{formatShares(holding.shares)}</b></div>
            <div className="hb-kv"><span>{t('估值日')}</span><b>{holding.lastUpdated}</b></div>
            <div className="hb-kv"><span>{t('估值来源')}</span><b>{t(holding.valuationSource || '最近一轮融资估值')}</b></div>
            <div className="hb-kv"><span>{t('累计分红')}</span><b>{formatExactAmount(dividend)}</b></div>
            <div className="hb-kv"><span>{t('收益口径')}</span><b>{t('市值 − 成本 + 分红')}</b></div>
          </div>

          {exitEvent ? (
            <div className="hb-sec">
              <div className="hb-sec-h">
                {t('退出进度')}
                <small>{t('预计净额')} HK$ {formatExactAmount(exitEvent.netAmount)}</small>
              </div>
              <div className="hb-osteps">
                {[t('已公告'), t('确认分配'), t('已到账')].map((x, i) => (
                  <div
                    key={x}
                    className={`hb-ostep${i + 1 < exitStep ? ' is-done' : i + 1 === exitStep ? ' is-now' : ''}`}
                  >
                    <div className="hb-ostep-bar" />
                    <span className="hb-ostep-txt">{x}</span>
                  </div>
                ))}
              </div>
              <p className="hb-meta-line" style={{ marginTop: 'var(--hb-s3)' }}>
                {t(exitEvent.exitType === 'ipo' ? 'IPO 退出' : '股权转让')}
                {exitEvent.createdAt ? ` · ${String(exitEvent.createdAt).slice(0, 10)}` : ''}
              </p>
              {exitEvent.status === 'announced' ? (
                <>
                  <p className="hb-meta-line">{t('确认收款明细后，平台将发起打款，预计 5-10 个工作日到账。')}</p>
                  <HbButton block onClick={() => setConfirmOpen(true)}>{t('确认收款明细')}</HbButton>
                </>
              ) : null}
              {exitEvent.status === 'paying' ? (
                <p className="hb-meta-line">{t('收款明细已确认，等待平台打款。')}</p>
              ) : null}
            </div>
          ) : null}

          <div className="hb-sec">
            <div className="hb-sec-h">{t('投后动态')}<small>{entries.length}</small></div>
            <ul className="hb-tl">
              {entries.map((e, i) => (
                <li
                  className={`hb-tl-row${e.link ? ' is-link' : ''}`}
                  key={`${e.date}-${i}`}
                  role={e.link ? 'button' : undefined}
                  tabIndex={e.link ? 0 : undefined}
                  onClick={e.link ? () => navigate(e.link) : undefined}
                  onKeyDown={e.link ? (ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      navigate(e.link);
                    }
                  } : undefined}
                >
                  <span className="hb-tl-date">{String(e.date).slice(5).replace('-', '/')}<br />{String(e.date).slice(0, 4)}</span>
                  <span className="hb-tl-main">
                    <b>{e.title}</b>
                    {e.type !== 'dividend' && e.type !== 'valuation' ? (
                      <span className="hb-docs-chip" style={{ marginLeft: 6 }}>{t(TYPE_LABEL[e.type] || '')}</span>
                    ) : null}
                    <p>{e.body}</p>
                  </span>
                  {e.link ? <span className="hb-tl-go" aria-hidden="true">›</span> : null}
                </li>
              ))}
            </ul>
          </div>

          <div style={{ marginTop: 'var(--hb-s5)' }}>
            <HbButton variant="outline" block onClick={() => navigate(`#project/${id}`)}>
              {t('查看项目档案')}
            </HbButton>
          </div>

          <p className="hb-note" style={{ marginTop: 'var(--hb-s4)' }}>
            {t('估值由管理人提供，按最近一次更新日回显；本页不含买卖与出入金。')}
          </p>
        </div>

        <HbSheet open={confirmOpen} title={t('确认收款明细')} onClose={() => setConfirmOpen(false)}>
          {exitEvent ? (
            <>
              <div className="hb-kv"><span>{t('退出方式')}</span><b>{t(exitEvent.exitType === 'ipo' ? 'IPO 退出' : '股权转让')}</b></div>
              <div className="hb-kv"><span>{t('本金')}</span><b>HK$ {formatExactAmount(exitEvent.costAmount)}</b></div>
              <div className="hb-kv"><span>{t('毛收益')}</span><b>HK$ {formatExactAmount(exitEvent.gainAmount)}</b></div>
              <div className="hb-kv"><span>{t('业绩报酬')}</span><b>−HK$ {formatExactAmount(exitEvent.carryAmount)}</b></div>
              <div className="hb-kv"><span>{t('预计净额')}</span><b>HK$ {formatExactAmount(exitEvent.netAmount)}</b></div>
              <p className="hb-meta-line">{t('确认后平台将发起打款，预计 5-10 个工作日到账。')}</p>
              <HbButton block onClick={handleConfirmExit}>{t('确认收款明细')}</HbButton>
            </>
          ) : null}
        </HbSheet>
      </div>
    </div>
  );
}
