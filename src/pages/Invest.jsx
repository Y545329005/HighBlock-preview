import { useState } from 'react';
import { useLang } from '../i18n';
import { ChevronDown, ChevronRight, NotebookText, MessageCircle, Target } from 'lucide-react';
import {
  getLiveProjectById,
  getProjectPortfolio,
  getProjectOrders,
  getMyExitProgress,
  getFundPortfolio,
  formatExactAmount,
  formatMoney,
  formatShares,
  projectTitle,
} from '../mock/data';
import { HbButton, HbEmpty, HbPill } from '../ui/components';
import InvestGuest from './InvestGuest';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 财富（2026-12-05 · 向探索页靠）：一级导航第二格 = 我投出去的东西。
//
// 三段分工：探索 = 能投的（72 份档案 + 路演）；财富 = 已投的（项目 + 基金）；
// 资金 = 剩下的钱（现金与出入金）。三页零交叉。
//
// 本页结构（与探索同一套语言：标题 + 金色计数、白底 masthead、封面、金线提示、15px 段头）：
//   ① 标题行：財富 + 3 筆項目 / 2 隻基金（24px 金字，照探索的统计位）
//   ② masthead：持仓市值 / 收益 / 成本 / 另有现金（白底，不再是深色 hero）
//   ③ 待处理：灰底 + 3px 金线提示块
//   ④ 项目 / 基金：52px 封面 + 名称/份额 + 金额/收益/估值日
//   ⑤ 历史折叠 → 组合结构 → 页脚
//
// 过程记录归各自详情：动态 / 退出进度 / 分红 → #holding/:id；咨询 → #inquiries。
// 基金状态（赎回中 / 锁定期至）留在基金页，本页只回答「持有什么、现在值多少」。

const sign = (v) => (v < 0 ? '−' : '+');
const shortDate = (v) => String(v || '').slice(0, 10);
// 行内估值日/净值日只到月日：完整日期在详情页；MM-DD 才放得进右侧三行。
const md = (v) => (v ? String(v).slice(5, 10) : '');
// 基金字标：取名称里的拉丁词（AIDC / IPO），没有就取前两个字。
const fundMark = (name) => {
  const latin = String(name || '').match(/[A-Za-z]{2,}/g);
  if (latin && latin.length) return latin[0].slice(0, 4).toUpperCase();
  return String(name || '').slice(0, 2);
};

function HoldingRow({ media, name, pill, meta, value, pnl, pnlDown, date, onOpen }) {
  return (
    <button type="button" className="hb-invest-row" onClick={onOpen}>
      {media}
      <span className="hb-invest-main">
        <span className="hb-invest-name">
          <span className="hb-invest-name-text">{name}</span>
          {pill}
        </span>
        <span className="hb-invest-meta">{meta}</span>
      </span>
      <span className="hb-invest-nums">
        <span className="hb-invest-val">
          {value}
          <ChevronRight size={14} aria-hidden="true" />
        </span>
        <span className={`hb-invest-pnl${pnlDown ? ' is-down' : ''}`}>{pnl}</span>
        <span className="hb-invest-date">{date}</span>
      </span>
    </button>
  );
}

export default function Invest({ navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const [historyOpen, setHistoryOpen] = useState(false);

  // 游客态（2026-12-02）：写死内容的静态页面，不是图片。见 InvestGuest.jsx 头注释。
  if (!isLoggedIn) {
    return <InvestGuest navigate={navigate} />;
  }

  const pf = getProjectPortfolio();
  const fundPf = getFundPortfolio();
  const orders = getProjectOrders();
  // 待处理只收「待定价确权」：未获配退款与已撤销是终态，进历史。
  const pending = orders.filter((o) => o.status === 'pending_confirm');
  const closed = orders.filter((o) => o.status === 'refunded' || o.status === 'cancelled');
  const exits = getMyExitProgress();
  const activeExits = exits.filter((e) => e.status !== 'completed');
  const doneExits = exits.filter((e) => e.status === 'completed');

  const holdValue = pf.value + fundPf.marketValueHKD;
  const holdCost = pf.cost + fundPf.costHKD;
  const holdPnl = pf.pnl + fundPf.pnlHKD;
  const holdPct = holdCost > 0 ? (holdPnl / holdCost) * 100 : 0;

  const empty = pf.rows.length === 0 && fundPf.rows.length === 0 && pending.length === 0 && closed.length === 0;
  const hasHoldings = pf.rows.length > 0 || fundPf.rows.length > 0;
  const historyCount = doneExits.length + closed.length;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-invest-top">
          <h1 className="hb-display">{t('财富')}</h1>
          <button type="button" className="hb-invest-tool" onClick={() => navigate('#portfolio-health')}>
            {t('组合结构')}
            <ChevronRight size={13} aria-hidden="true" />
          </button>
        </div>

        <div className="hb-body">
          {empty ? (
            <>
              <HbEmpty
                title={t('还没有持仓')}
                hint={t('项目与基金认购完成后，份额会显示在这里')}
              />
              <HbButton block variant="action" onClick={() => navigate('#projects')}>
                {t('浏览项目档案')}
              </HbButton>
            </>
          ) : (
            <>
              {/* 持仓市值卡（2026-12-06）：材质复用 .hb-pfolio（基金首页 / 持仓详情同一块深蓝），
                  财富页与它的两个下钻页同一张「钱的面」；金额字号在本页放大到 32px。 */}
              <section className="hb-pfolio hb-invest-mast" aria-label={t('持仓市值（HKD）')}>
                <div className="hb-invest-mast-rule" aria-hidden="true" />
                <div className="hb-pfolio-k">{t('持仓市值（HKD）')}</div>
                <div className="hb-pfolio-v">{formatMoney(holdValue)}</div>
                <div className={`hb-pfolio-pnl${holdPnl < 0 ? ' is-down' : ''}`}>
                  <strong>{sign(holdPnl)}{formatMoney(Math.abs(holdPnl))}</strong>
                  <span>{sign(holdPct)}{Math.abs(holdPct).toFixed(2)}%</span>
                </div>
              </section>

              {pending.length > 0 ? (
                <section className="hb-invest-pend" aria-label={t('处理中')}>
                  <div className="hb-invest-pend-head">
                    <b>{t('处理中')}</b>
                    <em>{pending.length}</em>
                    <button
                      type="button"
                      className="hb-invest-sec-link"
                      onClick={() => navigate('#payment-plan')}
                    >
                      {t('缴款计划')}
                      <ChevronRight size={13} aria-hidden="true" />
                    </button>
                  </div>
                  {pending.map((o) => {
                    const project = getLiveProjectById(o.projectId);
                    const name = project ? projectTitle(project, lang) : o.projectId;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        className="hb-invest-pend-row"
                        onClick={() => navigate(`#subscription-doc/${o.id}`)}
                      >
                        <span className="hb-invest-pend-main">
                          <b>{name} <HbPill tone="warn">{t('待确权')}</HbPill></b>
                          <span>{t('已签约，等待定价确权')}</span>
                        </span>
                        <span className="hb-invest-pend-side">
                          <span className="hb-invest-pend-amt">
                            {o.currency === 'USD' ? 'USD ' : 'HKD '}{formatExactAmount(o.amount)}
                          </span>
                          <span className="hb-invest-pend-go">
                            {t('查看回执')}
                            <ChevronRight size={13} aria-hidden="true" />
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </section>
              ) : null}

              {pf.rows.length > 0 ? (
                <>
                  <div className="hb-invest-sec">
                    <h2>{t('项目持仓')}</h2>
                    <span className="hb-invest-sec-sum">
                      {t('市值')} <b>{formatMoney(pf.value)}</b>
                    </span>
                  </div>
                  <div className="hb-invest-rows">
                    {pf.rows.map((h) => {
                      const project = getLiveProjectById(h.projectId);
                      const name = project ? projectTitle(project, lang) : h.projectName;
                      const dividend = Number(h.dividendReceived) || 0;
                      // 累计收益 = 市值 − 成本 + 已发放分红：与 hero / 持仓详情同口径。
                      const pnl = Number(h.currentValue) - Number(h.costBasis) + dividend;
                      const pct = Number(h.costBasis) > 0 ? (pnl / Number(h.costBasis)) * 100 : 0;
                      const exiting = activeExits.some((e) => e.projectId === h.projectId);
                      return (
                        <HoldingRow
                          key={h.id}
                          media={(
                            <span className="hb-invest-thumb" aria-hidden="true">
                              <span className="hb-invest-thumb-fb">{String(name || '').slice(0, 1)}</span>
                              {project?.coverImage ? (
                                <img
                                  src={project.coverImage}
                                  alt=""
                                  loading="lazy"
                                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                />
                              ) : null}
                            </span>
                          )}
                          name={name}
                          pill={exiting ? <HbPill tone="gold">{t('退出中')}</HbPill> : null}
                          meta={`${formatShares(h.shares)} ${t('份')}`}
                          value={formatMoney(h.currentValue)}
                          pnl={`${sign(pnl)}${formatMoney(Math.abs(pnl))} (${sign(pct)}${Math.abs(pct).toFixed(2)}%)`}
                          pnlDown={pnl < 0}
                          date={`${t('估值')} ${h.lastUpdated ? md(h.lastUpdated) : t('待公布')}`}
                          onOpen={() => navigate(`#holding/${h.projectId}`)}
                        />
                      );
                    })}
                  </div>
                </>
              ) : null}

              {fundPf.rows.length > 0 ? (
                <>
                  <div className="hb-invest-sec">
                    <h2>{t('基金持仓')}</h2>
                    <button
                      type="button"
                      className="hb-invest-sec-link"
                      onClick={() => navigate('#funds/products')}
                    >
                      {t('基金产品')}
                      <ChevronRight size={13} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="hb-invest-rows">
                    {fundPf.rows.map((row, i) => {
                      // 单只基金收益率 = pnl / costAmount（与基金页同口径，含已实现）。
                      const pct = row.costAmount > 0 ? (row.pnl / row.costAmount) * 100 : 0;
                      const name = t(row.fundName);
                      return (
                        <HoldingRow
                          key={row.id}
                          media={(
                            <span className={`hb-invest-tile${i % 2 === 1 ? ' is-alt' : ''}`} aria-hidden="true">
                              {fundMark(row.fundName)}
                            </span>
                          )}
                          name={name}
                          meta={`${formatShares(row.shares)} ${t('份')}`}
                          value={formatMoney(row.marketValue)}
                          pnl={`${sign(row.pnl)}${formatMoney(Math.abs(row.pnl))} (${sign(pct)}${Math.abs(pct).toFixed(2)}%)`}
                          pnlDown={row.pnl < 0}
                          date={`${t('净值')} ${row.navDate ? md(row.navDate) : t('待公布')}`}
                          onOpen={() => navigate(`#fund/${row.fundId}`)}
                        />
                      );
                    })}
                  </div>
                </>
              ) : null}

              {historyCount > 0 ? (
                <>
                  <button
                    type="button"
                    className={`hb-history-toggle${historyOpen ? ' is-open' : ''}`}
                    onClick={() => setHistoryOpen((v) => !v)}
                    aria-expanded={historyOpen}
                  >
                    <span>
                      {t('历史')}
                      {doneExits.length > 0 ? ` · ${doneExits.length} ${t('笔已退出')}` : ''}
                      {closed.length > 0 ? ` · ${closed.length} ${t('笔已结束')}` : ''}
                    </span>
                    <ChevronDown size={15} aria-hidden="true" />
                  </button>
                  {historyOpen ? (
                    <div className="hb-history-body">
                      {doneExits.map((e) => (
                        <div className="hb-history-row" key={e.id}>
                          <span>{e.projectName}</span>
                          <span>{t('已退出')} · {t('净额')} HK${formatMoney(e.netAmount)}</span>
                        </div>
                      ))}
                      {closed.map((o) => {
                        const project = getLiveProjectById(o.projectId);
                        const name = project ? projectTitle(project, lang) : o.projectId;
                        return (
                          <button
                            type="button"
                            className="hb-history-row"
                            key={o.id}
                            onClick={() => navigate(`#subscription-doc/${o.id}`)}
                          >
                            <span>{name}</span>
                            <span>{o.status === 'refunded' ? t('未获配 · 已退款') : t('已撤销')} · {shortDate(o.signedAt)} ›</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </>
              ) : null}
            </>
          )}

          {/* 服务（2026-12-06）：三个入口改宫格——列表行是「设置清单」的语言，
              三个并列入口读起来却像有先后；宫格与资金页的入口格同构，
              图标色按功能归类（靛 = 报告 / 蓝 = 记录 / 天蓝 = 时间）。
              计数「3 项」不再写：宫格本身可数，且有无持仓会在 3 / 2 之间变。 */}
          <div className="hb-invest-sec">
            <h2>{t('服务')}</h2>
          </div>
          <div className={`hb-svc-grid${hasHoldings ? '' : ' is-two'}`}>
            {hasHoldings ? (
              <button type="button" className="hb-svc-tile" onClick={() => navigate('#briefing')}>
                <span className="hb-svc-ico hb-svc-ico--indigo" aria-hidden="true"><NotebookText size={19} /></span>
                <span className="hb-svc-tx">
                  <span className="hb-svc-t">{t('投后简报')}</span>
                  <span className="hb-svc-s">{t('持仓、收益来源与本期事件')}</span>
                </span>
              </button>
            ) : null}
            <button type="button" className="hb-svc-tile" onClick={() => navigate('#inquiries')}>
              <span className="hb-svc-ico hb-svc-ico--blue" aria-hidden="true"><MessageCircle size={19} /></span>
              <span className="hb-svc-tx">
                <span className="hb-svc-t">{t('咨询记录')}</span>
                <span className="hb-svc-s">{t('提交过的问卷与跟进状态')}</span>
              </span>
            </button>
            <button type="button" className="hb-svc-tile" onClick={() => navigate('#planning')}>
              <span className="hb-svc-ico hb-svc-ico--sky" aria-hidden="true"><Target size={19} /></span>
              <span className="hb-svc-tx">
                <span className="hb-svc-t">{t('财富规划')}</span>
                <span className="hb-svc-s">{t('目标缺口与压力测试')}</span>
              </span>
            </button>
          </div>

          <p className="hb-small hb-pfolio-foot">
            {t('持仓为管理人确认后回显，份额与估值以其数值为准；本页不含买卖与出入金')}
          </p>
        </div>
      </div>
    </div>
  );
}
