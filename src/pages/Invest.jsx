import { useState } from 'react';
import { useLang } from '../i18n';
import { ChevronDown, ChevronRight, Eye, EyeOff, NotebookText, PieChart, Target } from 'lucide-react';
import {
  funds,
  getLiveProjectById,
  getProjectPortfolio,
  getProjectOrders,
  getPlatformTotalHKD,
  getMyExitProgress,
  getFundPortfolio,
  getPiStatusForUser,
  PI_STATUS,
  currentUser,
  formatMoney,
  formatShares,
  projectTitle,
  VALUATION_SOURCE_SHORT,
} from '../mock/data';
import { isFeatureVisible } from '../mock/features';
import { authNudgeState } from '../lib/accountStatus';
import { HbButton, HbEmpty, HbPill, HbTabs } from '../ui/components';
import InvestGuest from './InvestGuest';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 财富（2026-12-06 · 减负）
//
// 三段分工：探索 = 能投的（72 份档案 + 路演）；财富 = 已投的（项目 + 基金）；
// 资金 = 剩下的钱（现金与出入金）。三页零交叉。
//
// 本页只回答三层里最高频的一层：
//   ① 值多少、赚多少 → hero：持仓市值 + 收益胶囊（眼睛可遮罩）
//   ② 钱在哪 → 基金 / 项目两个一级页签（只放文字，金额在卡头/行内）
//   ③ 结构 / 收益从哪来 → 组合结构（服务宫格），不占首屏
//
// 页面顺序：
//   标题 → 平台资产入口 → 持仓市值 → 服务宫格 → 基金/项目页签 → 历史 → 页脚
//
// 2026-12-06 三轮（用户标注）：
//   · Tab 只留「项目 / 基金」文字，用与探索页同款的一级页签（金色下划线、墨色文字）；
//     金额不进 Tab，回到项目卡头与行内。
//   · 待确权条不再排「缴款日」：线上认购是下单即冻结、确权自动扣款，没有另行缴款；
//     条上只报「已冻结」，一笔直接进回执，多笔进「认购进度」列表（原缴款计划页改造）。
//   · hero 去掉收益构成三格与成本行，只留市值与收益；三格不再搬到别处（避免换个地方堆）。
//
// 2026-12-14（用户标注）：
//   · 页签换成「基金 / 项目」，默认落基金（项目退第二格）；页签顺序与默认值一起改，
//     并加模块级记忆，否则从项目详情返回会被甩回基金。
//   · 待确权行改落「认购进度」#payment-plan：回执回答「我签了什么」，进度页回答
//     「到哪一步、还要不要我操作」。行内再进回执，单据不丢。历史折叠里的已退款 / 已撤销是
//     终态单据，仍直接进回执。
//
// 过程记录归各自详情：动态 / 退出进度 / 分红 → #holding/:id；认购进程 → #payment-plan。
// 基金状态（赎回中 / 锁定期至）留在基金页，本页只回答「持有什么、现在值多少」。

const sign = (v) => (v < 0 ? '−' : '+');
const shortDate = (v) => String(v || '').slice(0, 10);
// 行内估值日/净值日只到月日：完整日期在详情页；MM-DD 才放得进右侧三行。
const md = (v) => (v ? String(v).slice(5, 10) : '');
const MASK = '••••';
// 待确权条上的冻结金额：只做状态展示，走概览口径（整数不带 .00）。
const CCY = { USD: 'US$', CNY: 'CN¥', HKD: 'HK$' };

// 页签记忆（模块级、不落 localStorage）：进基金/持仓详情返回会重挂本页，
// 组件的 useState 初值会回到默认值。默认已改成基金，若不记这一笔，
// 「项目签 → 项目详情 → 返回」会被甩回基金，等于丢了浏览位置（2026-11-16 同款）。
let rememberedListTab = null;

// 行首 monogram：拉丁词取 2–4 个字母（AIDC），中文名取首字（國）；都不是就取首字符。
// 不做「两字缩写」——中文名缩成两个字会与旁边的字段抢注意力，方块只负责定位行。
function monogramOf(name) {
  const s = String(name || '').trim();
  const latin = s.match(/^[A-Za-z0-9]+/);
  if (latin && latin[0].length >= 2 && latin[0].length <= 4) return latin[0].toUpperCase();
  return s.slice(0, 1);
}

function HoldingRow({ mono, name, pill, meta, value, pnl, pnlDown, date, onOpen }) {
  const monoText = mono || monogramOf(name);
  return (
    <button type="button" className="hb-invest-row" onClick={onOpen}>
      <span className={`hb-invest-mono${monoText.length > 1 ? ' is-tiny' : ''}`} aria-hidden="true">
        {monoText}
      </span>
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

// 待确权行（2026-12-06 四轮）：不是持仓，没有市值/收益/估值，三列一律 `--`；
// 金额在副行（已冻结），状态用「待确权」胶囊。整行进「认购进度」（#payment-plan）。
function PendingRow({ name, meta, onOpen }) {
  const { t } = useLang();
  return (
    <button type="button" className="hb-invest-row is-pending-row" onClick={onOpen}>
      <span className={`hb-invest-mono${monogramOf(name).length > 1 ? ' is-tiny' : ''}`} aria-hidden="true">
        {monogramOf(name)}
      </span>
      <span className="hb-invest-main">
        <span className="hb-invest-name">
          <span className="hb-invest-name-text">{name}</span>
          <HbPill tone="warn">{t('待确权')}</HbPill>
        </span>
        <span className="hb-invest-meta">{meta}</span>
      </span>
      <span className="hb-invest-nums is-muted">
        <span className="hb-invest-val">--</span>
        <span className="hb-invest-pnl">--</span>
        <span className="hb-invest-date">--</span>
        <ChevronRight size={14} className="hb-invest-pend-chev" aria-hidden="true" />
      </span>
    </button>
  );
}

export default function Invest({ navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  // null = 跟随数据落点：两类都有时默认基金；只有一类时直接落那一类。
  const [listTab, setListTab] = useState(() => rememberedListTab);
  const changeListTab = (key) => {
    rememberedListTab = key;
    setListTab(key);
  };

  // 游客态（2026-12-02）：写死内容的静态页面，不是图片。见 InvestGuest.jsx 头注释。
  if (!isLoggedIn) {
    return <InvestGuest navigate={navigate} />;
  }

  const pf = getProjectPortfolio();
  const fundPf = getFundPortfolio();
  // 资产总览入口（2026-12-07）：与总览页同一口径（现金 + 基金 + 项目）；
  // 入口跟 features.wealth 走，隐藏功能时不留死链。
  const platformTotal = getPlatformTotalHKD();
  const overviewEnabled = isFeatureVisible('wealth');
  // 2026-12-06：过期 PI 仍能看基金持仓与赎回；产品页与申购才需要 PI。
  const piOk = getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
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
  // 月度开放的产品（当前 = 多策略 FOF）持有后用旗舰卡；其余基金仍是行。
  // 判据取产品条款（openFrequency），不硬编码基金 id——后台新建同频产品也会自动走旗舰卡。
  const monthlyFundIds = new Set(funds
    .filter((f) => f.dealing?.openFrequency === 'monthly-end')
    .map((f) => f.id));
  const flagshipRows = fundPf.rows.filter((r) => monthlyFundIds.has(r.fundId));
  const plainFundRows = fundPf.rows.filter((r) => !monthlyFundIds.has(r.fundId));

  const empty = pf.rows.length === 0 && fundPf.rows.length === 0 && pending.length === 0 && closed.length === 0;
  // 资格空态（2026-12-07）：没有持仓的真实原因若是「认证没过」，空态要说真话并给出路。
  // 复用探索页进度条同一份「第一道未过的闸门」映射（authNudgeState）；全过（null）才显示普通空态。
  const gate = authNudgeState(currentUser);
  const gateIsPi = gate && (gate.target === '#kyc-pi' || gate.target === '#pi-submitted');
  const hasHoldings = pf.rows.length > 0 || fundPf.rows.length > 0;
  // 待确权订单也占「项目」这一类：它虽然还不是持仓，但要出现在项目列表里，
  // 否则只有待确权、没有已确权项目时，项目页签会整段消失。
  const hasProjectItems = pf.rows.length > 0 || pending.length > 0;
  const hasFund = fundPf.rows.length > 0;
  // 两类都有才出页签；只有一类时直接展示列表，不造一个空切换。
  const showTabs = hasProjectItems && hasFund;
  // 记忆值可能已不可达（项目全部退出 / 基金全部赎回后只剩一类）：回落到仍在的那一类。
  const rememberedReachable = listTab === 'projects' ? hasProjectItems : listTab === 'funds' ? hasFund : false;
  const activeTab = showTabs
    ? (rememberedReachable ? listTab : 'funds')
    : (hasFund ? 'funds' : hasProjectItems ? 'projects' : null);

  const historyCount = doneExits.length + closed.length;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-invest-top">
          <h1 className="hb-display">{t('财富')}</h1>
        </div>

        <div className="hb-body">
          {/* 总资产入口（2026-12-07）：财富页原第一个数字是持仓市值，缺一个「总财富」的锚点；
              一行放在 hero 上方，不占卡片位；总额为 0 时不渲染空链接。
              认证未过（gate 非空）时入口隐藏——空态写着「认证后开启」、上方却已亮出平台资产，
              自相矛盾。2026-12-08 起认证全过 + 无持仓走真实骨架（hero 出真值 0），
              条件从 !empty 放宽为 !empty || !gate：已认证即显示，语义 =「持仓 0、平台有钱」；
              PI 过期但有持仓的用户不受影响（服务面保留，2026-12-06 口径）。 */}
          {overviewEnabled && platformTotal > 0 && (!empty || !gate) ? (
            <button
              type="button"
              className="hb-ov-entry"
              aria-label={t('平台资产总览')}
              onClick={() => navigate('#wealth-overview')}
            >
              <span className="hb-ov-entry-k">{t('平台资产')}</span>
              <span className="hb-ov-entry-r">
                <b>{formatMoney(platformTotal)}</b>
                <ChevronRight size={15} aria-hidden="true" />
              </span>
            </button>
          ) : null}
          {/* 空仓两态（2026-12-08）：认证没过（gate 非空）保持「说真话给出路」的门控空态；
              认证全过走下方真实骨架——hero 出 0、宫格剩财富规划、项目段给空态行，
              页面结构与有持仓后一致，不再与门控版式同构（方案一，杨青拍板）。 */}
          {empty && gate ? (
            <>
              <HbEmpty
                title={t(gateIsPi ? '完成专业投资者认证后开启财富视图' : '完成实名认证后开启财富视图')}
                hint={t('认证通过后，项目与基金持仓会在这里显示')}
              />
              <HbButton block variant="action" onClick={() => navigate(gate.target)}>
                {t(gate.cta)}
              </HbButton>
            </>
          ) : (
            <>
              {/* 持仓市值卡（2026-12-06 减负）：只回答「值多少、赚多少」。
                  收益构成（项目未实现 / 分红 / 基金浮动）属于「收益从哪来」，去组合结构页；
                  放在首屏会让第一层同时承担解释性信息。 */}
              <section className="hb-pfolio hb-invest-mast" aria-label={t('持仓市值（HKD）')}>
                <div className="hb-invest-mast-rule" aria-hidden="true" />
                <div className="hb-invest-mast-k">
                  <span className="hb-pfolio-k">{t('持仓市值（HKD）')}</span>
                  {holdValue > 0 ? (
                    <button
                      type="button"
                      className="hb-invest-eye"
                      aria-label={hidden ? t('显示金额') : t('隐藏金额')}
                      aria-pressed={hidden}
                      onClick={() => setHidden((v) => !v)}
                    >
                      {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  ) : null}
                </div>
                <div className="hb-pfolio-v">{hidden ? MASK : formatMoney(holdValue)}</div>
                {holdValue > 0 ? (
                  <div className={`hb-invest-pnlpill${holdPnl < 0 ? ' is-down' : ''}`}>
                    {hidden
                      ? MASK
                      : `${sign(holdPnl)}${formatMoney(Math.abs(holdPnl))} · ${sign(holdPct)}${Math.abs(holdPct).toFixed(2)}%`}
                  </div>
                ) : null}
                {/* 空仓副行（2026-12-08 方案一）：能渲染到 hero 的 empty 必然 gate 为 null
                    （gate 非空走门控空态分支，不进这里）。词条复用现有，不新增 i18n。 */}
                {empty ? (
                  <div className="hb-invest-mast-sub">{t('项目与基金认购完成后，份额会显示在这里')}</div>
                ) : null}
              </section>

              {/* 服务（2026-12-06 二轮）：组合结构换下咨询记录——后者是服务过程，不是资产；
                  移到「我的 → 服务与记录」。无持仓时只剩财富规划，单列铺满。 */}
              <div className={`asset-grid hb-invest-svc${hasHoldings ? '' : ' is-one'}`}>
                {hasHoldings ? (
                  <button type="button" className="asset-tile asset-tile--indigo" onClick={() => navigate('#briefing')}>
                    <span className="asset-tile-ico"><NotebookText size={18} aria-hidden="true" /></span>
                    <span className="asset-tile-t">{t('投后简报')}</span>
                  </button>
                ) : null}
                {hasHoldings ? (
                  <button type="button" className="asset-tile asset-tile--blue" onClick={() => navigate('#portfolio-health')}>
                    <span className="asset-tile-ico"><PieChart size={18} aria-hidden="true" /></span>
                    <span className="asset-tile-t">{t('组合结构')}</span>
                  </button>
                ) : null}
                <button type="button" className="asset-tile asset-tile--sky" onClick={() => navigate('#planning')}>
                  <span className="asset-tile-ico"><Target size={18} aria-hidden="true" /></span>
                  <span className="asset-tile-t">{t('财富规划')}</span>
                </button>
              </div>
              {/* 认购进度常驻入口（2026-12-15）：之前只有待确权行与项目详情订单卡两处，
                  没有待确权单时页面就无法从界面进入；有任一笔项目订单即显示。 */}
              {orders.length > 0 ? (
                <button
                  type="button"
                  className="hb-invest-planlink"
                  onClick={() => navigate('#payment-plan')}
                >
                  <span>{t('认购进度')}</span>
                  <span className="hb-invest-planlink-r">
                    {pending.length > 0 ? `${pending.length} ${t('笔待确权')}` : null}
                    <ChevronRight size={15} aria-hidden="true" />
                  </span>
                </button>
              ) : null}

              {/* 项目 / 基金：与探索页同款的一级页签（金色下划线、墨色文字）。
                  Tab 只放文字，金额留在卡头/行内——标签会随语言和数量变长，金额不进去。 */}
              {showTabs ? (
                <div className="hb-invest-tabs">
                  <HbTabs
                    fill
                    ariaLabel={t('持仓')}
                    value={activeTab}
                    onChange={changeListTab}
                    items={[
                      { key: 'funds', label: t('基金列表') },
                      { key: 'projects', label: t('项目列表') },
                    ]}
                  />
                </div>
              ) : null}

              {activeTab === 'projects' && hasProjectItems ? (
                <div className="hb-invest-card">
                  <div className="hb-invest-card-head">
                    <h2>{showTabs ? t('持仓') : t('项目持仓')}</h2>
                    <span className="hb-invest-sec-sum">
                      {t('市值')} <b>{hidden ? MASK : (pf.rows.length > 0 ? formatMoney(pf.value) : '--')}</b>
                    </span>
                  </div>
                  {/* 待确权订单不是持仓，但用户要求把它放进项目列表，用「待确权」状态行。
                      没有市值/收益/估值，三列显式给 `--`；金额放在副行（已冻结）。
                      2026-12-14：点行进「认购进度」（#payment-plan），不是直接进回执——
                      回执是签约那一刻的单据，回答不了「现在到哪一步」。进度页行内再进回执。 */}
                  {pending.map((o) => {
                    const project = getLiveProjectById(o.projectId);
                    const name = project ? projectTitle(project, lang) : o.projectId;
                    return (
                      <PendingRow
                        key={o.id}
                        name={name}
                        meta={`${t('已冻结')} ${CCY[o.currency] || 'HK$'}${formatMoney(o.amount)}`}
                        onOpen={() => navigate(`#payment-plan/${o.id}`)}
                      />
                    );
                  })}
                  {pf.rows.map((h) => {
                    const project = getLiveProjectById(h.projectId);
                    const name = project ? projectTitle(project, lang) : h.projectName;
                    const dividend = Number(h.dividendReceived) || 0;
                    // 累计收益 = 市值 − 成本 + 已发放分红：与持仓详情同口径。
                    const pnl = Number(h.currentValue) - Number(h.costBasis) + dividend;
                    const pct = Number(h.costBasis) > 0 ? (pnl / Number(h.costBasis)) * 100 : 0;
                    const exiting = activeExits.some((e) => e.projectId === h.projectId);
                    return (
                      <HoldingRow
                        key={h.id}
                        name={name}
                        pill={exiting ? <HbPill tone="warn">{t('退出中')}</HbPill> : null}
                        meta={`${formatShares(h.shares)} ${t('份')}`}
                        value={hidden ? MASK : formatMoney(h.currentValue)}
                        pnl={hidden
                          ? MASK
                          : `${sign(pnl)}${formatMoney(Math.abs(pnl))} (${sign(pct)}${Math.abs(pct).toFixed(2)}%)`}
                        pnlDown={pnl < 0}
                        date={`${t('估值')} ${h.lastUpdated ? md(h.lastUpdated) : t('待公布')}${h.valuationSource ? ` · ${t(VALUATION_SOURCE_SHORT[h.valuationSource] || h.valuationSource)}` : ''}`}
                        onOpen={() => navigate(`#holding/${h.projectId}`)}
                      />
                    );
                  })}
                </div>
              ) : null}

              {activeTab === 'funds' && hasFund ? (
                <>
                  {/* 有页签时页签下沿已是分隔线，段头不再叠一条 border-top。 */}
                  <div className={`hb-invest-sec${showTabs ? ' is-tabbed' : ''}`}>
                    <h2>{t('基金持仓')}</h2>
                    <span className="hb-invest-sec-links">
                      {/* 2026-12-10：产品列表移到探索第四段，财富只回答「已投的」；
                          基金账户视图（基金资产 + 交易与对账 + 全部持仓）的入口也落在这里，
                          探索货架不再显示任何持仓信息。 */}
                      {!piOk ? (
                        <button
                          type="button"
                          className="hb-invest-sec-link"
                          onClick={() => navigate('#pi-services')}
                        >
                          {t('了解专业投资者服务')}
                          <ChevronRight size={13} aria-hidden="true" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="hb-invest-sec-link"
                        onClick={() => navigate('#funds/holdings')}
                      >
                        {t('持仓明细')}
                        <ChevronRight size={13} aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                  <div>
                    {flagshipRows.map((row) => {
                      const name = t(row.fundName);
                      const info = row.redeemInfo || {};
                      const lockedLabel = info.redeemable > 0
                        ? t('可赎回')
                        : (info.earliestUnlock
                          ? `${t('锁定期至')} ${String(info.earliestUnlock).slice(0, 7)}`
                          : t('锁定期内'));
                      return (
                        <button
                          key={row.id}
                          type="button"
                          className="hb-invest-card is-flagship"
                          onClick={() => navigate(piOk ? `#fund/${row.fundId}` : `#fund-redeem/${row.id}`)}
                        >
                          <span className="hb-invest-flag-head">
                            <span className="hb-invest-flag-title">
                              <span className="hb-invest-mono" aria-hidden="true">{monogramOf(name)}</span>
                              <span className="hb-invest-flag-name">
                                <span className="hb-invest-name-text">{name}</span>
                                <span className="hb-invest-meta">{t('月度开放')}</span>
                              </span>
                            </span>
                            <HbPill tone={info.redeemable > 0 ? 'ok' : 'gold'}>{lockedLabel}</HbPill>
                          </span>
                          <span className="hb-invest-flag-facts">
                            <span>
                              <span className="hb-invest-fact-k">{t('市值')}</span>
                              <b>{hidden ? MASK : formatMoney(row.marketValue)}</b>
                            </span>
                            <span>
                              <span className="hb-invest-fact-k">{t('份额')}</span>
                              <b>{formatShares(row.shares)}</b>
                            </span>
                            <span>
                              <span className="hb-invest-fact-k">{t('单位净值')}</span>
                              <b>{Number(row.nav).toFixed(4)}</b>
                            </span>
                          </span>
                        </button>
                      );
                    })}
                    {plainFundRows.length > 0 ? (
                      <div className="hb-invest-card">
                        {plainFundRows.map((row) => {
                          // 单只基金收益率 = pnl / costAmount（与基金页同口径，含已实现）。
                          const pct = row.costAmount > 0 ? (row.pnl / row.costAmount) * 100 : 0;
                          const name = t(row.fundName);
                          return (
                            <HoldingRow
                              key={row.id}
                              name={name}
                              meta={`${formatShares(row.shares)} ${t('份')}`}
                              value={hidden ? MASK : formatMoney(row.marketValue)}
                              pnl={hidden
                                ? MASK
                                : `${sign(row.pnl)}${formatMoney(Math.abs(row.pnl))} (${sign(pct)}${Math.abs(pct).toFixed(2)}%)`}
                              pnlDown={row.pnl < 0}
                              date={`${t('净值')} ${row.navDate ? md(row.navDate) : t('待公布')}`}
                              onOpen={() => navigate(piOk ? `#fund/${row.fundId}` : `#fund-redeem/${row.id}`)}
                            />
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}

              {/* 认证全过、无持仓（2026-12-08 方案一）：项目段给空态行与描边按钮，
                  段结构与有持仓后一致（描边 = 视觉锚点回到 hero，实心整宽按钮是
                  「还有事要办」的语言）；基金入口给一条去产品列表的路。
                  gate = null 时 piOk 恒真，链接直接落产品列表，无需 PI 分支。 */}
              {empty ? (
                <>
                  <div className="hb-invest-card">
                    <div className="hb-invest-card-head">
                      <h2>{t('项目持仓')}</h2>
                      <span className="hb-invest-sec-sum">{t('市值')} <b>--</b></span>
                    </div>
                    <div className="hb-invest-emptyrow">{t('认购完成后，项目会显示在这里')}</div>
                    <div className="hb-invest-emptyact">
                      <HbButton block variant="outline" onClick={() => navigate('#projects')}>
                        {t('浏览项目档案')}
                      </HbButton>
                    </div>
                  </div>
                  <div className="hb-invest-sec">
                    <button
                      type="button"
                      className="hb-invest-sec-link"
                      onClick={() => navigate('#funds')}
                    >
                      {t('去探索看基金')}
                      <ChevronRight size={13} aria-hidden="true" />
                    </button>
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
                          <span>{t('已退出')} · {t('净额')} HK$ {formatMoney(e.netAmount)}</span>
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

          <p className="hb-small hb-pfolio-foot">
            {t('持仓为管理人确认后回显，份额与估值以其数值为准；本页不含买卖与出入金')}
          </p>
        </div>
      </div>
    </div>
  );
}
