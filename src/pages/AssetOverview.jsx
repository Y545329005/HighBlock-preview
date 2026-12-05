import { useState } from 'react';
import { ArrowLeft, Bitcoin, ChevronRight, CreditCard, Download, Eye, EyeOff, FileText, History, Landmark, Upload } from 'lucide-react';
import {
  getFundPortfolio, myFundOrders, formatExactAmount, cryptoModuleEnabled,
  getMandateSummaryForUser, getMandateWithdrawFrozen, cryptoPortfolioOf, hasAgreedDigitalAssets,
  convertToHKD, getProjectFundsInFlight, getProjectPortfolio, getMyExitProgress,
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
//
// 2026-12-05（基金域拆出，当前）：
//   ㉗ 资产页只做跨域投影：hero 一个总数 + 现金/基金/项目（+委托/数字资产）构成行 + 资金动作；
//      构成行是恒等式，不是明细，每行是对应域的唯一入口。
//   ㉘ 基金持仓明细、基金交易、基金产品链全部归 #funds；基金交易格删除，
//      待确认计数移到基金行副行。资产页不再有基金持仓卡 / 基金产品链接。
//   ㉙ 历史「hero 分解格」「基金持仓卡」已撤除；下方 ㉒/㉔ 等旧注释只作沿革记录。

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
  // 认购在途（2026-12-05）：项目认购签约即占用可用余额，确权才扣款。
  // 资产页必须与认购页的「可用余额」同口径，否则同一笔钱在两张页面是两个数。
  const projectInFlight = getProjectFundsInFlight();
  const inFlightHKD = ['HKD', 'USD', 'CNY']
    .reduce((s, c) => s + convertToHKD(projectInFlight[c] || 0, c), 0);

  // 现金构成（2026-11-03 多币种）：只列「可用 > 0」的币种，且至少两种才显示。
  // 不显示的话，美元余额会变成总资产里一块「看不到的折合金额」（10-28 踩过）。
  // 2026-12-05：按币种扣掉该币种的认购在途，否则这一行合计（9,914,000）会比
  // 上面构成行的「可用」（9,524,000）多出正好 39 万，同一屏两个「可用」。
  const cashSplit = p.cash
    .map(c => ({ ...c, available: c.available - (projectInFlight[c.currency] || 0) }))
    .filter(c => c.available > 0);
  const mask = '••••';
  // 累计收益率 = 累计收益（含已实现）/ 成本；与显示金额同一口径，
  // 不能沿用 p.pnlPct（那只是未实现/成本，会出现金额与括号百分比对不上）。
  const heroPct = costHKD > 0 ? (pnlHKD / costHKD) * 100 : 0;

  // 构成行 = 全局投影（2026-12-05）：资产页只给一个总数 + 分域构成，
  // 不展开每只基金/每个项目的明细。每一行都是对应域的唯一入口。
  // 现金行含冻结与认购在途；总额 = 现金 + 基金 + 项目（+ 委托/数字资产）。
  const cashAvailableHKD = Math.max(0, p.availableHKD - inFlightHKD);
  const exitCount = getMyExitProgress().filter(e => e.status !== 'completed').length;
  const fundSub = [
    holdingCount > 0 ? `${holdingCount} ${t('只')}` : t('暂无持仓'),
    pendingCount > 0 ? `${pendingCount} ${t('笔待确认')}` : '',
  ].filter(Boolean).join(' · ');
  const projectSub = [
    projectPf.rows.length > 0 ? `${projectPf.rows.length} ${t('笔')}` : t('暂无持仓'),
    exitCount > 0 ? `${exitCount} ${t('笔退出中')}` : '',
  ].filter(Boolean).join(' · ');

  // 流动性四态（2026-12-05 修正）：
  // 原口径「30 天内 = 冻结 + 基金市值」把 f2 的 507 万锁定期份额（2027-10 才解锁）
  // 也算成 30 天内可动用，同时漏掉 39 万认购在途（三格加起来比总额少）。
  // 现在按「钱此刻是什么状态」拆：现金 / 可赎回 / 处理中 / 锁定期内，
  // 四格相加 = 总额；不再出现「30 天内」这种平台保证不了的期限。
  const fundPf = getFundPortfolio();
  const fundLiq = fundPf.rows.reduce((acc, r) => {
    const nav = r.nav || 0;
    const ri = r.redeemInfo || {};
    const shares = r.shares || 0;
    const redeemable = ri.redeemable || 0;
    const locked = ri.locked || 0;
    acc.redeemable += redeemable * nav;
    acc.locked += locked * nav;
    // 既未解锁也未锁定 = 已冻结（挂赎回/待处理的份额）
    acc.frozen += Math.max(0, shares - redeemable - locked) * nav;
    return acc;
  }, { redeemable: 0, locked: 0, frozen: 0 });
  // 分位四舍五入会让「四格相加」比总额多 1 分（两档都进位时）。先把三档取整到分，
  // 第四档用「总额(到分) − 三档之和」补齐，屏幕上就严格闭合；差异只会落在「处理中」1 分。
  const cents = (v) => Math.round(v * 100) / 100;
  const cashCents = cents(cashAvailableHKD);
  const redeemCents = cents(fundLiq.redeemable);
  const lockedCents = cents(fundLiq.locked + projectPf.value);
  const ladderRows = [
    { k: '立即可用', v: cashCents },
    { k: '可赎回', v: redeemCents },
    // 「处理中」= 总额 − 其余三档：兜住分位四舍五入。新增资产类别必须同步进上面三档，
    // 否则这一格会明显膨胀（不是静默吞掉，它在屏幕上就是那一格）。
    { k: '处理中', v: Math.max(0, cents(totalHKD) - cashCents - redeemCents - lockedCents) },
    { k: '锁定期内', v: lockedCents },
  ];
  const assetRows = [
    {
      key: '现金与冻结',
      sub: `${t('可用')} ${hidden ? mask : formatExactAmount(cashAvailableHKD)} · ${t('冻结')} ${hidden ? mask : formatExactAmount(p.frozenHKD)}${inFlightHKD > 0 ? ` · ${t('认购在途')} ${hidden ? mask : formatExactAmount(inFlightHKD)}` : ''}`,
      value: p.cashHKD,
      to: '#transactions',
    },
    { key: '基金', sub: fundSub, value: p.marketValueHKD, to: '#funds' },
    { key: '项目持仓', sub: projectSub, value: projectPf.value, to: '#invest' },
    ...(mandateActive ? [{
      key: '委托资产',
      sub: mandate.account && mandate.portfolio.cash.some(c => getMandateWithdrawFrozen(mandate.account.id, c.currency) > 0)
        ? t('含提取处理中')
        : '',
      value: mandate.portfolio.totalHKD,
      to: `#mandate-detail/${mandate.account.id}`,
    }] : []),
    ...(crypto ? [{
      key: '数字资产',
      sub: t('由 {entity} 保管').replace('{entity}', providerName(lang)),
      value: crypto.totalHKD,
      to: '#crypto',
    }] : []),
  ];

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
      </div>

      {/* 构成行（2026-12-05）：一个总数 + 三/五行分域构成，每行都是对应域的唯一入口。
          不列单只基金、不列单个项目；点行进去看明细。 */}
      <div className="asset-compo">
        {assetRows.map((row) => (
          <button type="button" className="asset-compo-row" key={row.key} onClick={() => navigate(row.to)}>
            <span className="asset-compo-main">
              <span className="asset-compo-k">{t(row.key)}</span>
              {row.sub ? <span className="asset-compo-sub">{row.sub}</span> : null}
            </span>
            <span className="asset-compo-v">{hidden ? mask : formatExactAmount(row.value)}</span>
            <span className="asset-compo-go" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      {cashSplit.length > 1 && (
        <p className="asset-cash-split">
          <span className="asset-cash-split-k">{t('现金构成')}</span>
          {cashSplit.map(c => (
            <span key={c.currency}>{c.symbol} {hidden ? mask : formatExactAmount(c.available)}</span>
          ))}
        </p>
      )}

      {/* 流动性阶梯（2026-12-05 修正口径）：四格相加 = 总额。
          原「30 天内」把 24 个月锁定的基金市值算成可动用，已改为按状态拆。 */}
      <div className="asset-ladder">
        {ladderRows.map((x) => (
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

    </div>
  );
}
