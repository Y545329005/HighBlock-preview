import { useLang } from '../i18n';
import { ChevronRight } from 'lucide-react';
import {
  currentUser,
  formatCurrency,
  formatExactAmount,
  formatShares,
  getLiveProjectById,
  getProjectPortfolio,
  getProjectDividends,
  getProjectOrders,
  getMyExitProgress,
  projectTitle,
  contentText,
  subscriptionStatusLabels,
  subscriptions,
} from '../mock/data';
import { updatesForProject } from '../mock/projectUpdates';
import { HbButton, HbEmpty, HbList, HbPill, HbRow } from '../ui/components';
import InvestGuest from './InvestGuest';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 投资（2026-12-03 定版）：一级导航第二格 = 我的投资。
//
// 一期口径（业务 2026-12-03）：不含线上出入金、不含基金；项目投资全部线下完成，
// APP 只回显「我投了什么、现在值多少」。所以这一页只有两段：
//   ① 项目持仓：份额 / 市值 / 收益 / 估值日，数据来自 holdings（运营录入）
//   ② 咨询记录：仍有下文的那几条（有持仓的项目不重复出现）
//
// 不做「我的往来」那类聚合列表：意向登记 / 提交问题 / 资料申请在后台都没有受理端，
// 放上来只是把「我提交过但没人处理」摆给用户看。等后台有队列与状态再加。
//
// 分成两段的判据：持仓是结果（钱），咨询记录是过程（谈）。有持仓的项目只出现在结果里，
// 否则同一个项目在上下两处各出现一次，读者会以为有两条业务。

const SUB_TONE = { submitted: 'gold', allocated: 'gold', signed: 'ok', unallocated: 'plain' };

const sign = (v) => (v < 0 ? '−' : '+');
const shortDate = (v) => String(v || '').slice(0, 10);

export default function Invest({ navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();

  // 游客态（2026-12-02）：写死内容的静态页面，不是图片。见 InvestGuest.jsx 头注释。
  if (!isLoggedIn) {
    return <InvestGuest navigate={navigate} />;
  }

  const pf = getProjectPortfolio();
  const dividends = getProjectDividends();
  const heldIds = new Set(pf.rows.map((h) => h.projectId).filter(Boolean));
  // 最新动态（2026-12-05）：每笔持仓的运营条目各取一条，按日期倒序取 3 条。
  // 点进去是该笔持仓的详情页——不是项目档案。
  const latestUpdates = pf.rows
    .flatMap((h) => {
      const project = getLiveProjectById(h.projectId);
      const name = project ? projectTitle(project, lang) : h.projectName;
      return updatesForProject(h.projectId).map((u) => ({ ...u, projectId: h.projectId, projectName: name }));
    })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 3);
  // 咨询记录：当前用户的问卷记录，且未形成持仓（形成持仓的只在上方显示）
  const records = subscriptions
    .filter((s) => s.userId === currentUser.id && !heldIds.has(s.projectId))
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

  // 认购记录（2026-12-05）：未形成持仓的订单——待确权、未获配退款、已撤销。
  // 已确权的只出现在「项目持仓」，同一条业务不在两段各显示一次。
  const orderRecords = getProjectOrders()
    .filter((o) => o.status !== 'confirmed')
    .slice()
    .sort((a, b) => String(b.signedAt).localeCompare(String(a.signedAt)));
  const inFlightOrders = orderRecords.filter((o) => o.status === 'pending_confirm');
  // 退出进度（2026-12-05）：当前用户持有项目的退出事件，进行中与已完成都保留
  const exitProgress = getMyExitProgress();

  const empty = pf.rows.length === 0 && records.length === 0 && orderRecords.length === 0;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          {/* 2026-12-04：页头右侧「资产账户 ›」删除——资产已是底栏一级 Tab，
              同一目的地不再留第二个入口（12-04 当天曾为补入口加过一次，本轮随四格底栏撤回）。 */}
          <div className="hb-invest-head">
            <h1 className="hb-display" style={{ margin: '8px 0 0' }}>{t('我的投资')}</h1>
          </div>
        </div>

        <div className="hb-body">
          {empty ? (
            <>
              <HbEmpty
                title={t('还没有投资记录')}
                hint={t('持仓由线下认购后录入；咨询记录在项目档案里提交后显示')}
              />
              <HbButton block variant="action" onClick={() => navigate('#projects')}>
                {t('浏览项目档案')}
              </HbButton>
            </>
          ) : (
            <>
              {orderRecords.length > 0 ? (
                <>
                  <h2 className="hb-h2 hb-sec-h">
                    {t('认购记录')}
                    <em>{orderRecords.length}</em>
                  </h2>
                  <div className="hb-sublist">
                    {orderRecords.map((o) => {
                      const project = getLiveProjectById(o.projectId);
                      const name = project ? projectTitle(project, lang) : o.projectId;
                      const state = o.status === 'pending_confirm' ? t('待定价确权')
                        : o.status === 'refunded' ? t('未获配 · 已退款') : t('已撤销');
                      return (
                        <HbRow
                          key={o.id}
                          label={name}
                          sub={`${o.id} · ${state}`}
                          value={`${o.currency === 'USD' ? '$' : 'HK$'}${formatExactAmount(o.amount)}`}
                          onClick={() => navigate(`#subscription-doc/${o.id}`)}
                          chevron
                        />
                      );
                    })}
                  </div>
                </>
              ) : null}

              {pf.rows.length > 0 ? (
                <>
                  <section className="hb-pfolio" aria-label={t('投资市值（HKD）')}>
                    <div className="hb-pfolio-k">{t('投资市值（HKD）')}</div>
                    <div className="hb-pfolio-v">{formatExactAmount(pf.value)}</div>
                    <div className="hb-pfolio-pnl">
                      <strong>{sign(pf.pnl)}{formatExactAmount(Math.abs(pf.pnl))}</strong>
                      <span>{t('累计收益')} · {sign(pf.pnlPct)}{Math.abs(pf.pnlPct).toFixed(2)}%</span>
                    </div>
                    <div className="hb-pfolio-cost">
                      {t('投入成本')} <em>{formatExactAmount(pf.cost)}</em>
                    </div>
                  </section>

                  <h2 className="hb-h2 hb-sec-h">
                    {t('项目持仓')}
                    <em>{pf.rows.length}</em>
                  </h2>
                  <div className="hb-pholdlist">
                    {pf.rows.map((h) => {
                      const project = getLiveProjectById(h.projectId);
                      const name = project ? projectTitle(project, lang) : h.projectName;
                      const dividend = Number(h.dividendReceived) || 0;
                      // 累计收益 = 市值 − 成本 + 已发放分红：与 hero / 持仓详情同口径。
                      const pnl = Number(h.currentValue) - Number(h.costBasis) + dividend;
                      const pct = Number(h.costBasis) > 0 ? (pnl / Number(h.costBasis)) * 100 : 0;
                      return (
                        <div
                          className="hb-phold"
                          key={h.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => navigate(`#holding/${h.projectId}`)}
                          onKeyDown={(ev) => {
                            if (ev.key === 'Enter' || ev.key === ' ') {
                              ev.preventDefault();
                              navigate(`#holding/${h.projectId}`);
                            }
                          }}
                          aria-label={`${name} ${t('持仓详情')}`}
                        >
                          <div className="hb-phold-top">
                            <span className="hb-phold-name">{name}</span>
                            <span className="hb-phold-shares">{formatShares(h.shares)} {t('份')}</span>
                          </div>
                          <div className="hb-phold-row">
                            <span className="hb-phold-value">{formatExactAmount(h.currentValue)}</span>
                            <span className={`hb-phold-pnl${pnl < 0 ? ' is-down' : ''}`}>
                              {sign(pnl)}{formatExactAmount(Math.abs(pnl))} ({sign(pct)}{Math.abs(pct).toFixed(2)}%)
                            </span>
                          </div>
                          <div className="hb-phold-note">
                            <span>
                              {t('估值日')} {h.lastUpdated}
                              {dividend > 0 ? ` · ${t('累计分红')} ${formatExactAmount(dividend)}` : ''}
                            </span>
                            <span className="hb-textact">{t('持仓详情')} ›</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : null}

              {latestUpdates.length > 0 ? (
                <section className="hb-sec">
                  <h2 className="hb-h2 hb-sec-h">
                    {t('最新动态')}
                    <em>{latestUpdates.length}</em>
                  </h2>
                  {latestUpdates.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      className="hb-task"
                      onClick={() => navigate(`#holding/${u.projectId}`)}
                    >
                      <span className="hb-task-main">
                        <b>{contentText(u.title, lang)}</b>
                        <span>{u.projectName} · {u.date}</span>
                      </span>
                      <ChevronRight size={15} className="hb-task-go" aria-hidden="true" />
                    </button>
                  ))}
                </section>
              ) : null}

              {exitProgress.length > 0 ? (
                <>
                  <h2 className="hb-h2 hb-sec-h">
                    {t('退出进度')}
                    <em>{exitProgress.length}</em>
                  </h2>
                  {exitProgress.map((e) => {
                    const step = e.status === 'completed' ? 3 : e.status === 'confirmed' ? 2 : 1;
                    const label = e.status === 'completed' ? t('已完成')
                      : e.status === 'confirmed' ? t('待收款') : t('已公告');
                    return (
                      <div className="hb-exit" key={e.id}>
                        <div className="hb-exit-head">
                          <strong>{e.projectName}</strong>
                          <HbPill tone={e.status === 'completed' ? 'ok' : 'gold'}>{label}</HbPill>
                        </div>
                        <div className="hb-exit-meta">
                          {t(e.exitType === 'ipo' ? 'IPO 退出' : '股权转让')}
                          {' · '}
                          {t('预计净额')} HK${formatExactAmount(e.netAmount)}
                        </div>
                        <div className="hb-osteps" aria-hidden="true">
                          {[t('已公告'), t('确认分配'), t('已到账')].map((x, i) => (
                            <div key={x} className={`hb-ostep${i + 1 < step ? ' is-done' : i + 1 === step ? ' is-now' : ''}`}>
                              <div className="hb-ostep-bar" />
                              <span className="hb-ostep-txt">{x}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </>
              ) : null}

              {records.length > 0 ? (
                <>
                  <h2 className="hb-h2 hb-sec-h">
                    {t('咨询记录')}
                    <em>{records.length}</em>
                  </h2>
                  <div className="hb-sublist">
                    {records.map((rec) => {
                      const project = getLiveProjectById(rec.projectId);
                      const name = project ? projectTitle(project, lang) : rec.projectName;
                      return (
                        <button
                          key={rec.id}
                          type="button"
                          className="hb-actcard"
                          onClick={() => navigate(`#my-subscription/${rec.id}`)}
                        >
                          <span className="hb-actcard-main">
                            <span className="hb-actcard-title">{name}</span>
                            <span className="hb-actcard-meta">
                              <HbPill tone={SUB_TONE[rec.status] || 'plain'}>
                                {t(subscriptionStatusLabels[rec.status] || subscriptionStatusLabels.submitted)}
                              </HbPill>
                              <span className="hb-actcard-when">
                                {Number(rec.amount) > 0 ? `HK$ ${formatCurrency(Number(rec.amount))} · ` : ''}
                                {shortDate(rec.createdAt)}
                              </span>
                            </span>
                          </span>
                          <span className="hb-actcard-go">{t('记录')} ›</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}

              <p className="hb-small hb-pfolio-foot">
                {t('持仓由线下认购后回显，份额与估值以管理人确认的数值为准；本页不含买卖与出入金')}
              </p>
            </>
          )}
          {dividends.length > 0 ? (
            <>
              <h2 className="hb-h2 hb-sec-h">
                {t('分红记录')}
                <em>{dividends.length}</em>
              </h2>
              <HbList>
                {dividends.map((r) => (
                  <HbRow
                    key={r.id}
                    label={r.projectName}
                    sub={`${r.payDate} · ${formatShares(r.shares)} ${t('份')} × ${formatExactAmount(r.perShare)}`}
                    value={(
                      <span className="hb-dividend-value">
                        <strong>{formatExactAmount(r.amount)}</strong>
                        <HbPill tone={r.status === 'paid' ? 'ok' : 'gold'}>
                          {t(r.status === 'paid' ? '已发放' : '待发放')}
                        </HbPill>
                      </span>
                    )}
                  />
                ))}
              </HbList>
            </>
          ) : null}

          {/* 年度足迹（2026-12-05）：年终回看的入口挂在台账底部——
              首屏先回答「我投了什么」，回看是第二动作。 */}
          <button type="button" className="hb-entry" onClick={() => navigate('#annual-review')}>
            <span className="hb-entry-main">
              <b>{t('年度投资足迹')}</b>
              <small>{t('这一年的参与记录')}</small>
            </span>
            <ChevronRight size={16} className="hb-entry-go" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
