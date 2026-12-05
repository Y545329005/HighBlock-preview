import { useState } from 'react';
import { ArrowLeft, Bitcoin, ClipboardList, ChevronRight, CreditCard, Download, Eye, EyeOff, FileText, History, Landmark, Upload } from 'lucide-react';
import { keyed } from '../lib';
import {
  getFundPortfolio, myFundOrders, formatExactAmount, formatShares, CURRENCY_META, cryptoModuleEnabled,
  getMandateSummaryForUser, getMandateWithdrawFrozen, cryptoPortfolioOf, hasAgreedDigitalAssets,
  convertToHKD, getProjectFundsInFlight, getProjectPortfolio,
} from '../mock/data';
import { useLang } from '../i18n';
import { providerName } from '../mock/services';
import { isFeatureHidden, isFeatureLocked } from '../mock/features';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';
import '../ui/modules.css';

// 资产总览（2026-10-28 结构重做 + 标注反馈）
// 定位：只读聚合层——只回答「我有多少钱 / 钱在哪 / 赚了多少 / 要做什么」，自己不发起交易。
//
// 本轮修的结构病：
//   ① 持仓市值与累计收益曾在 hero、持仓行、卡尾三处各出现一次 → 卡尾整块删除，收益的「含已实现」并入 hero；
//   ② 同一页并存 20,590,317 / 1948万 / HK$ 12,500,000 三套数字格式 → 全页统一「两位小数」；
//   ③ 份额 2 位档与赎回页 4 位口径对不上 → 统一 formatShares；
//   ④ 「我的交易」两个入口 → 只留动作瓦片，并挂待确认计数。
//
// 标注反馈（同日第二轮）：
//   ⑤ 币种在 hero 标签里声明过一次就够，金额不再重复带 HK$；
//   ⑥ 赎回不在资产页直接发起——整行进基金详情，操作在详情的固定底栏里；
//   ⑦ 首期不做多币种：现金卡删除，演示钱包的 USD/CNH 余额一并清零。
//
// 标注反馈（2026-11-02 第三轮，减密度）：
//   ⑧ hero 收益行只留「累计收益」一个字段，「含已实现」细分挪去基金结单；
//   ⑨ 分解行删「占总资产」标题与百分比——标签自解释，占比无决策价值；
//   ⑩ 持仓行 meta 一行只给一个状态线索，总份额/在途明细归基金详情。
//
// 富途对照（2026-11-02 第四轮）：
//   ⑪ hero 右上加 12 个月迷你走势，点击进 #asset-trend——该页此前全站无入口；
//   ⑫ 总资产标签旁加隐藏金额开关（演示 / 投屏场景遮全卡金额）。
//
// 用户定版（2026-11-02 第六轮）：
//   ⑬ 持仓卡 = 表头在顶（名称/份额 · 金额/收益），行内只放数值，
//      标签不再逐行重复；状态线索（可赎回/锁定期/在途）在基金详情；
//   ⑭ 收益率替代「较上周/昨日」：私募净值周频或月频、更新时间不稳定，
//      百分比（累计收益/成本）任意时点都成立；
//   ⑮ hero 累计收益合并一行 + 括号收益率；移除迷你走势（盈亏分析前期不做，不提供跳转）。
//
// 明细 Tab 化（2026-11-16）：
//   ⑯ hero 是跨账户聚合层（回答「我有多少钱」），恒定不进页签；操作瓦片（资金域动作，
//      回答「要做什么」）上移到 hero 直下，高频可达；
//   ⑰ 明细区改互斥页签「基金持仓｜委托账户」——**当轮推翻（同日 v3）**：
//      委托与基金持仓是两本账，不该共用列表容器；页签容器是全员结构成本，
//      违反「特例不入侵多数人」原则，整块撤除；
//   ⑱ 委托入口卡连同「已签约未授权」提示一并移除（拍板：签约进度改纯线下告知，
//      后台 AdminConfig 的入口卡文案配置保留，待未来其他触点使用）；
//   ⑲ 委托面板「单据」链接删除——与动作区「结单」重复指向 #fund-statements；
//   ⑳ 页签状态不持久化：回页重置到「基金持仓」默认。
//
// 委托账户降级金刚区入口（2026-11-16 v3 定版）：
//   ㉑ 委托在资产页的唯一存在形式 = 金刚区一个条件格子（mandateActive 才渲染，
//      结单之后、数字资产之前），想查看跳专属页 #mandate-detail/{id}；
//   ㉒ hero「委托资产」分解行保留（条件渲染）——否则总资产恒等式破洞（差一块对不上账）；
//      顺序定版：可用现金 → 持仓市值 → 委托资产 → 冻结中（两个条件项靠尾，前两位全员恒定）；
//   ㉓ 金刚区口径放宽为「资金动作 + 账户入口」，4 列布局，上限 8 格，超出先讨论准入；
//      同日文案/排序定版：域分行（行1 现金域，行2 域入口+凭证压轴）、
//      「我的交易」→「基金交易」（v3 后委托域独立，旧名语义漂移）、
//      「资金明细」→「资金流水」（与「结单」分工：逐笔进出 vs 定期汇总）；
//   ㉔ 明细卡恢复全员简单态：card-header「基金持仓」无条件常驻，委托面板及配套样式删除。
//
// 2026-12-04（四格底栏）：资产从「我的」两行入口升为一级 Tab，本页第一次成为落地页。
//   ㉕ 只换皮、不重排：根节点套 .hb-app + 引 tokens/kit/bridge，asset-* 定制块的表面
//      （阴影/圆角/浅底）在 bridge.css 末尾补规则；恒等式、金刚区排序、持仓行结构一律不动。
//   ㉖ 页头标题放大到 display 档——它是与探索 / 投资同级的一级页，17px 会读成子页。

const money = (currency, value) => {
  const symbol = CURRENCY_META[String(currency || '').toUpperCase()]?.symbol || '';
  return `${symbol} ${formatExactAmount(value)}`;
};

export default function AssetOverview({ navigate, goBack, embed = false }) {
  const { t, lang } = useLang();
  const [hidden, setHidden] = useState(false);
  const p = getFundPortfolio();
  // 项目持仓计入平台资产（2026-12-05）：资产页此前只算现金 + 基金，比全景财富少 10.1M，
  // 同一个「总资产」出现两个数。收益口径同步加项目盈亏，恒等式才闭合。
  const projectPf = getProjectPortfolio();
  // 委托账户（2026-11-16 v3 定版）：仅「已授权」客户可见，存在形式 = 金刚区一个格子
  // （㉑）+ hero 分解行（㉒，恒等式必要项）；未授权（含已签约未授权）资产页无委托痕迹。
  // 2026-12-05：功能整体 hidden 时连资产口径一起收掉——只藏入口会让「委托资产」行
  // 在总额里露出来却无处可点。数据与页面保留，features.js 改回 live 即恢复。
  const mandateHidden = isFeatureHidden('mandate');
  const mandate = mandateHidden
    ? { state: 'none', account: null, agreement: null, portfolio: null }
    : getMandateSummaryForUser();
  const mandateActive = !mandateHidden && mandate.state === 'active' && !!mandate.portfolio;
  // 数字资产（2026-12-04）：托管账户，属于用户的资产，但不是基金主体保管的资产。
  // 只有「模块开启 + 服务未锁 + 已签署数字资产服务」才计入——未开通的用户没有这个账户，
  // 先显示金额再要求开通会造成「看得见、动不了」的假象。
  const cryptoLocked = isFeatureLocked('crypto');
  const crypto = !cryptoLocked && cryptoModuleEnabled && hasAgreedDigitalAssets() ? cryptoPortfolioOf() : null;
  const totalHKD = p.totalHKD + projectPf.value
    + (mandateActive ? mandate.portfolio.totalHKD : 0) + (crypto ? crypto.totalHKD : 0);
  // 收益合计口径：基金盈亏 + 项目持仓盈亏 + 委托盈亏——与 hero 金额同一口径。
  const pnlHKD = p.pnlHKD + projectPf.pnl + (mandateActive ? mandate.portfolio.pnlHKD : 0);
  const costHKD = p.costHKD + projectPf.cost + (mandateActive ? mandate.portfolio.costHKD : 0);
  const pendingCount = myFundOrders().filter(o => o.status === 'pending_confirm').length;
  const holdingCount = p.rows.length;
  // 现金构成（2026-11-03 多币种）：只列「可用 > 0」的币种，且至少两种才显示。
  // 不显示的话，美元余额会变成总资产里一块「看不到的折合金额」（10-28 踩过）。
  const cashSplit = p.cash.filter(c => c.available > 0);
  const mask = '••••';
  // 累计收益率 = 累计收益（含已实现）/ 成本；与显示金额同一口径，
  // 不能沿用 p.pnlPct（那只是未实现/成本，会出现金额与括号百分比对不上）。
  const heroPct = costHKD > 0 ? (pnlHKD / costHKD) * 100 : 0;

  // 分解行 = 总资产的恒等式（㉒ 顺序定版：可用现金 → 持仓市值 → 委托资产 → 冻结中，
  // 两个条件项靠尾，前两位全员恒定）。委托资产只在「已授权可见」时占一行：
  // 未授权客户看到的分解行与今天完全一致（两行），不出现「有入口没金额」的空行。
  // 认购在途（2026-12-05）：项目认购签约即占用可用余额，确权才扣款。
  // 资产页必须与认购页的「可用余额」同口径，否则同一笔钱在两张页面是两个数；
  // 做法是把它从「可用现金」挪到「认购在途」，总额不变（守恒）。
  const projectInFlight = getProjectFundsInFlight();
  const inFlightHKD = ['HKD', 'USD', 'CNY']
    .reduce((s, c) => s + convertToHKD(projectInFlight[c] || 0, c), 0);
  const parts = [
    { key: '可用现金', value: Math.max(0, p.availableHKD - inFlightHKD) },
    { key: '基金持仓', value: p.marketValueHKD },
    // 项目持仓（2026-12-05）：平台资产 = 现金 + 基金 + 项目；不加这一行，
    // hero 总额会比全景财富少 10.1M，用户对不上账。
    { key: '项目持仓', value: projectPf.value },
    // 委托提取标注（2026-11-16）：在途提取仍计入委托资产（恒等式①），只标注不减值
    ...(mandateActive ? [{
      key: '委托资产',
      value: mandate.portfolio.totalHKD,
      sub: mandate.account && mandate.portfolio.cash.some(c => getMandateWithdrawFrozen(mandate.account.id, c.currency) > 0)
        ? t('含提取处理中')
        : '',
    }] : []),
    // 数字资产（2026-12-04）：并入总资产，但不进四项分解的等分格——
    // 保管人是拉丁长名，塞进 2 列网格会在 320 窄屏折三行。
    // 单独一条全宽行，金额 + 保管人各占一行。
    ...(inFlightHKD > 0 ? [{ key: '认购在途', value: inFlightHKD }] : []),
    { key: '冻结中', value: p.frozenHKD },
  ].filter(part => part.key !== '冻结中' || part.value > 0);

  return (
    <div className="page asset-overview-page hb-app">
      {embed ? (
        <div className="market-sticky">
          <div className="market-header">
            <div className="market-header-title">
              <button className="back-btn" aria-label={t('返回')} onClick={() => goBack('#wealth')}>
                <ArrowLeft size={20} />
              </button>
              <h1>{t('资产')}</h1>
            </div>
          </div>
        </div>
      ) : (
        <div className="subpage-sticky asset-head">
          <div className="page-header">
            <h1>{t('资产')}</h1>
          </div>
        </div>
      )}

      <div className="asset-hero-card">
        <span className="asset-hero-label">
          {t('平台资产（折合 HKD）')}
          {crypto ? <span className="asset-hero-tag">{t('含托管账户')}</span> : null}
          {/* 隐藏金额开关（2026-11-02，对照富途）：演示 / 投屏场景一键遮住整卡金额，
              遮一半不如遮全套——大数字、累计收益、分解行一起遮。 */}
          <button
            type="button"
            className="asset-hero-eye"
            aria-label={hidden ? t('显示金额') : t('隐藏金额')}
            aria-pressed={hidden}
            onClick={() => setHidden(v => !v)}
          >
            {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </span>
        <div className="asset-hero-value">{hidden ? `${mask}${mask}` : formatExactAmount(totalHKD)}</div>
        {/* 累计收益合并一行 + 括号收益率（2026-11-02 用户定版）：这一项只有一个事实，
            拆两行是机械执行「统一上下」；收益率给金额一个量级参照。 */}
        <div className="asset-hero-change">
          <span className="asset-hero-change-k">{t('累计收益')}</span>
          {hidden ? (
            <strong className="is-masked">{mask}</strong>
          ) : (
            <span className={`asset-hero-change-v ${pnlHKD >= 0 ? 'up' : 'down'}`}>
              <b>
                {pnlHKD >= 0 ? '+' : '-'}{formatExactAmount(Math.abs(pnlHKD))}
              </b>
              <em className="asset-hero-change-pct">
                {lang === 'en' ? '(' : '（'}{heroPct >= 0 ? '+' : ''}{heroPct.toFixed(2)}%{lang === 'en' ? ')' : '）'}
              </em>
            </span>
          )}
        </div>
        {/* 分解行 = 总资产的恒等式（可用现金 + 持仓市值 + 冻结），同样标签在上、数值在下 */}
        <div className="asset-hero-parts">
          {parts.map(part => (
            <div key={part.key} className="asset-hero-part">
              <span className="asset-hero-part-k">{t(part.key)}</span>
              <strong className="asset-hero-part-v">{hidden ? mask : formatExactAmount(part.value)}</strong>
              {part.sub && !hidden && <span className="asset-hero-part-sub">{part.sub}</span>}
            </div>
          ))}
        </div>
        {/* 托管资产单列一行（2026-12-04）：数字资产在总资产里，但由独立主体保管。
            金额与保管人分两行，避免长主体名挤进四等分格。 */}
        {crypto ? (
          <div className="asset-custody">
            <div className="asset-custody-main">
              <span className="asset-custody-k">{t('数字资产')}</span>
              <strong className="asset-custody-v">{hidden ? mask : formatExactAmount(crypto.totalHKD)}</strong>
            </div>
            <span className="asset-custody-by">
              {t('由 {entity} 保管').replace('{entity}', providerName(lang))}
            </span>
          </div>
        ) : null}
        {cashSplit.length > 1 && (
          <p className="asset-cash-split">
            <span className="asset-cash-split-k">{t('现金构成')}</span>
            {cashSplit.map(c => (
              <span key={c.currency}>{c.symbol} {hidden ? mask : formatExactAmount(c.available)}</span>
            ))}
          </p>
        )}
      </div>

      {/* 流动性阶梯（2026-12-05）：从下线的「全景财富」搬来的一行。
          客户关心的是「多久能拿到钱」，不需要一个页面。
          口径：立即可用 = 可用现金；30 天内 = 冻结 + 基金市值；锁定期内 = 项目持仓。 */}
      <div className="asset-ladder">
        {[
          { k: '立即可用', v: Math.max(0, p.availableHKD - inFlightHKD) },
          { k: '30 天内', v: p.frozenHKD + p.marketValueHKD },
          { k: '锁定期内', v: projectPf.value },
        ].map((x) => (
          <div className="asset-ladder-cell" key={x.k}>
            <span className="asset-ladder-k">{t(x.k)}</span>
            <b className="asset-ladder-v">{hidden ? mask + mask : formatExactAmount(x.v)}</b>
          </div>
        ))}
      </div>
      {/* 操作（金刚区，2026-11-16 v3 + 同日文案/排序定版）：4 列、上限 8 格，超出先讨论准入。
          域分行体系：行1 = 现金域（入金/出金/资金流水/银行卡），行2 = 域入口 + 全账户凭证压轴
          （基金交易/委托账户/数字资产/结单）。命名构词归一：现金动作、域名词、记录凭证。
          资金申请页已并入「资金流水」（同一笔钱只出一次），空出的格子给银行卡管理。
          2026-11-16 上移到 hero 直下：动作区不随明细切换，高频入口紧贴总资产。 */}
      <div className="asset-actions">
        <button className="asset-action" onClick={() => navigate('#fund-operation/deposit')}>
          <span className="asset-action-icon"><Download size={18} /></span>
          <span>{t('入金')}</span>
        </button>
        <button className="asset-action" onClick={() => navigate('#fund-operation/withdraw')}>
          <span className="asset-action-icon"><Upload size={18} /></span>
          <span>{t('出金')}</span>
        </button>
        <button className="asset-action" onClick={() => navigate('#transactions')}>
          <span className="asset-action-icon"><History size={18} /></span>
          <span>{t('资金流水')}</span>
        </button>
        <button className="asset-action" onClick={() => navigate('#bank-cards')}>
          <span className="asset-action-icon"><CreditCard size={18} /></span>
          <span>{t('银行卡')}</span>
        </button>
        <button className="asset-action" onClick={() => navigate('#fund-orders')}>
          <span className="asset-action-icon">
            <ClipboardList size={18} />
            {pendingCount > 0 && <i className="asset-action-dot" aria-hidden="true">{pendingCount}</i>}
          </span>
          <span>{t('基金交易')}</span>
        </button>
        {/* 委托账户格（2026-11-16 v3 ㉑）：委托在资产页的唯一入口，仅授权客户渲染；
            内容归专属页，格子只承载「你有两本账」这一个事实 */}
        {mandateActive && (
          <button className="asset-action" onClick={() => navigate(`#mandate-detail/${mandate.account.id}`)}>
            <span className="asset-action-icon"><Landmark size={18} /></span>
            <span>{t('委托账户')}</span>
          </button>
        )}
        {/* 数字资产格（2026-11-05 标注）：集团钱包入口；未开放时该格不渲染。
            2026-12-04：不再经服务目录——直接进 #crypto，未签署数字资产服务时
            由路由层 DigitalAssetBoundary 弹出开通确认页（全站仍只有一道门）。
            2026-12-03 锁态：服务未开闸时入口仍可见，点进去落「敬请期待」。 */}
        {cryptoModuleEnabled && (
          <button className="asset-action" onClick={() => navigate('#crypto')}>
            <span className="asset-action-icon"><Bitcoin size={18} /></span>
            <span>{t('数字资产')}</span>
            {cryptoLocked ? <span className="asset-action-lock">{t('即将上线')}</span> : null}
          </button>
        )}
        {/* 结单压轴（2026-11-16 文案/排序定版）：金刚区按域分行——行1 现金域（进/出/流水/工具），
            行2 域入口 + 凭证；结单是全账户凭证（法币+数字资产+基金+资金往来），
            置于所有域入口之后 = 「点完具体域，核对总账时来这里」。挂基金域（#fund-statements
            由它承载）属历史落点，2026-11-13 已裁定入口归资产页 */}
        <button className="asset-action" onClick={() => navigate('#fund-statements')}>
          <span className="asset-action-icon"><FileText size={18} /></span>
          <span>{t('结单')}</span>
        </button>
      </div>

      {/* 项目持仓（2026-12-05）：已并入 hero 的「平台资产」，这里给一个明细落点——
          金额在分解行里出现一次，动作在旁边，不重复讲第二遍。 */}
      <button type="button" className="asset-service-row" onClick={() => navigate('#invest')}>
        <span>{t('项目持仓')}</span>
        <span className="asset-service-note">{formatExactAmount(projectPf.value)} ›</span>
      </button>

      {/* 资产域（2026-12-05）：日历 / 质押。全景财富已下线（features.wealth），
          外部自报资产与平台资产重复，流动性阶梯改在 hero 下一行。 */}
      <button type="button" className="asset-service-row" onClick={() => navigate('#calendar/cash/asset')}>
        <span>{t('日历')}</span>
        <span className="asset-service-note">{t('事项与现金流')} ›</span>
      </button>
      <button
        type="button"
        className="asset-service-row"
        onClick={() => navigate(isFeatureLocked('pledge') ? '#coming-soon/pledge' : '#pledge')}
      >
        <span>{t('质押额度')}</span>
        <span className="asset-service-note">
          {isFeatureLocked('pledge') ? t('即将上线') : t('持仓可借')} ›
        </span>
      </button>

      {/* 换汇（2026-12-04）：11-02 口径暂停，入口保留为锁态——功能消失比「即将上线」更难解释 */}
      <button type="button" className="asset-service-row" onClick={() => navigate('#coming-soon/fx')}>
        <span>{t('换汇')}</span>
        <span className="asset-service-note">{t('即将上线')} ›</span>
      </button>

      {/* 组合诊断（2026-12-05）：资产页回答「有多少」，诊断回答「结构怎么样」。
          四项指标全部由当前持仓派生，口径见 PortfolioHealth 页头注释。 */}
      <button type="button" className="hb-entry" onClick={() => navigate('#portfolio-health')}>
        <span className="hb-entry-main">
          <b>{t('组合诊断')}</b>
          <small>{t('集中度、流动性、币种与锁定期，一页看清')}</small>
        </span>
        <ChevronRight size={16} className="hb-entry-go" aria-hidden="true" />
      </button>

      {/* 明细卡（2026-11-16 v3 ㉔）：恢复全员简单态——card-header 常驻，
          单一「基金持仓」列表；委托内容归 #mandate-detail 专属页。 */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title no-margin">{t('基金持仓')}</h2>
          {/* 2026-12-05：基金撤出底栏后，产品列表的唯一入口在这里 */}
          <button type="button" className="btn-link" onClick={() => navigate('#funds')}>
            {t('基金产品')} ›
          </button>
        </div>
        {holdingCount === 0 && (
          <div className="empty-state">
            <p className="text-muted">{t('暂无持仓')}</p>
            <p className="text-muted text-sm">{t('完成一笔申购并经财务确认后，份额会显示在这里')}</p>
          </div>
        )}
        {holdingCount > 0 && (
          <>
            {/* 表头提到卡片顶部（2026-11-02 用户定版）：标签只出现一次，行内只放数值，
                每只基金不再重复「持仓金额 / 累计收益」；左列名称+份额，右列金额+收益（收益率）。 */}
            <div className="asset-hold-colhead">
              <span>{t('名称 / 份额')}</span>
              <span>{t('金额 / 收益')}</span>
            </div>
            <div className="asset-hold-list">
              {p.rows.map(h => {
                // 行内收益与金额、百分比同币种（2026-11-03）：此前折 HKD 后不带符号，
                // 美元持仓会出现「$1,000 金额 + 假设是港币的收益」——同一行两种币种。
                const totalPnl = h.pnl;
                // 括号里的百分比与金额同口径：累计收益（含已实现）/ 成本
                const pct = h.costAmount > 0 ? (h.pnl / h.costAmount) * 100 : 0;
                return (
                  /* 整行进基金详情：资产页不再放「赎回」按钮（标注反馈 2026-10-28），
                     处置操作只在详情的固定底栏里，一处口径。 */
                  <div
                    key={h.id}
                    className="asset-hold-row"
                    {...keyed(() => navigate(`#fund/${h.fundId}`))}
                    onClick={() => navigate(`#fund/${h.fundId}`)}
                    aria-label={`${t(h.fundName)} · ${t('查看详情')}`}
                  >
                    <span className="asset-hold-left">
                      <span className="asset-hold-name">{t(h.fundName)}</span>
                      <span className="asset-hold-shares">{formatShares(h.shares)} {t('份')}</span>
                    </span>
                    <span className="asset-hold-right">
                      <strong className="asset-hold-amount">{money(h.currency, h.marketValue)}</strong>
                      <span className={`asset-hold-pnl ${totalPnl >= 0 ? 'up' : 'down'}`}>
                        <b>
                          {totalPnl >= 0 ? '+' : '-'}{formatExactAmount(Math.abs(totalPnl))}
                        </b>
                        <em className="asset-hold-pct">
                          {lang === 'en' ? '(' : '（'}{pct >= 0 ? '+' : ''}{pct.toFixed(2)}%{lang === 'en' ? ')' : '）'}
                        </em>
                      </span>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
