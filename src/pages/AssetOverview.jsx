import { useState } from 'react';
import {
  Banknote, Bitcoin, CalendarDays, ChevronRight, Coins, CreditCard, Eye, EyeOff, FileText, History, Lock,
} from 'lucide-react';
import {
  getFundPortfolio, cryptoModuleEnabled,
  getMandateSummaryForUser, cryptoPortfolioOf, hasAgreedDigitalAssets,
  convertToHKD, getProjectFundsInFlight, formatMoney,
  currentUser,
} from '../mock/data';
import { authNudgeState } from '../lib/accountStatus';
import { fmtCryptoExact } from '../components/CryptoBits';
import { useLang } from '../i18n';
import { isFeatureHidden, isFeatureLocked, featureEntry, featureState } from '../mock/features';
import { HbButton } from '../ui/components';
import ServiceGate from '../components/ServiceGate';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 资金（2026-12-14 定版）：一级导航第四格 = 所有的钱。
//
// 三段分工：探索 = 能投的；财富 = 已投的；资金 = 剩下的钱。
// 本页只回答「还有多少钱、能不能动」——不列持仓明细，也不放「另有持仓」的跨页数。
//
// 金额区 = 无卡纯排版（A + V1，2026-12-14 效果稿拍板）：
//   ① 一屏一个主数字：总额 33px，然后是「可用」一行；冻结 / 认购在途 / 委托账户
//      只在 >0 时作异常行出现（整行进资金明细）。常態日只剩 2 个数字。
//   ② 删掉半圆弧与三段两位小数百分比：百分比是跨币种折算推出的派生量，不支撑任何动作；
//      冻结 / 在途是钱的时态，不是配置比例。深蓝卡是财富页「投资结果」的锚，
//      资金页用 3px 青瓷短标 + 字号 + 留白分层（重卡 / 轻排版分工）。
//   ③ 法币 / 数币用金额块内的小分段切换（不是页面级筛选）：只换金额区与动作按钮，
//      宫格不随 tab 变。按钮跟随语境——法币入金走银行转账、数币充币走托管地址，
//      两条通道的页面与前置条件完全不同（2026-12-08 推翻 12-06「按钮不随 tab 变」）。
//   ④ 金额走 formatMoney：整数不显示 .00，真有分位才保留两位；单据/订单仍用
//      formatExactAmount。数币行给数量（fmtCryptoExact）+ 折合金额，不给百分比。
//
// 口径（不变）：可用 = 余额 − 冻结 − 认购在途；总额 = 可用 + 冻结 + 认购在途（+ 委托账户，若开通）。
// 数币总额 = 托管账户各币种折合 HKD 之和；委托账户（若开通）归在法币 tab。

export default function AssetOverview({ navigate, initialTab }) {
  const { t } = useLang();
  const [hidden, setHidden] = useState(false);
  // 数币未开通时的开通闸门（2026-12-10）：胶囊撤掉后，这是唯一的开通入口。
  const [gateOpen, setGateOpen] = useState(false);
  // null = 跟随数据落点：法币为 0 且数币有余额时默认看数币，避免先甩一个 0。
  // 2026-12-10：#asset/crypto 深链（旧 #crypto 重定向）直接落数币签。
  const [tabPref, setTab] = useState(initialTab === 'crypto' ? 'crypto' : null);

  const p = getFundPortfolio();

  // PI 认证引导（2026-12-07）：出入金挂在 KYC 层（PI 挡销售不挡账户），但认购需要 PI。
  // KYC 已过、PI 未过的用户在标题下方给一行页面级提示，先读提示再进内容；
  // 分态与财富页空态同一份 authNudgeState 映射：审核中 → 查看进度，未提交/过期 → 去认证。
  const gate = authNudgeState(currentUser);
  // 2026-12-10 精简：句子不上首页，只留一枚小标记；完整说明进 aria 与目标页。
  const piHint = gate
    && (gate.target === '#kyc-pi' || gate.target === '#pi-submitted')
    ? {
        label: gate.target === '#pi-submitted' ? t('PI 审核中') : t('PI 未认证'),
        aria: gate.target === '#pi-submitted'
          ? t('专业投资者认证审核中，通过后可将资金用于认购')
          : t('完成专业投资者认证后，可将资金用于认购'),
        target: gate.target,
        pending: gate.target === '#pi-submitted',
      }
    : null;

  // 委托账户：功能 hidden 时连金额一起收掉，只藏入口会让总额露出来却无处可点。
  const mandateHidden = isFeatureHidden('mandate');
  const mandate = mandateHidden
    ? { state: 'none', account: null, agreement: null, portfolio: null }
    : getMandateSummaryForUser();
  const mandateActive = !mandateHidden && mandate.state === 'active' && !!mandate.portfolio;

  // 数字资产：托管账户里的钱，属于资金但不是基金主体保管；未开通就不计入。
  // 2026-12-16 能力开关：hidden 连数币签一起收掉；locked 保留数币签作「即将开放」信号（空态预告）；
  // live 才计算并展示余额与动作（红线：crypto 隐藏时资产页不能露出任何数币痕迹）。
  const cryptoState = featureState('crypto');
  const cryptoHidden = cryptoState === 'hidden';
  const cryptoLocked = cryptoState === 'locked';
  const crypto = cryptoState === 'live' && cryptoModuleEnabled && hasAgreedDigitalAssets() ? cryptoPortfolioOf() : null;

  // 法币总额 = 现金（+ 委托账户，若开通）。数字资产单独成 tab，不再并入这个数。
  const cashTotalHKD = p.cashHKD + (mandateActive ? mandate.portfolio.totalHKD : 0);

  // 认购在途（2026-12-05）：签约即占用可用余额，确权才扣款。
  // 本页必须与认购页的「可用余额」同口径，否则同一笔钱在两页是两个数。
  const projectInFlight = getProjectFundsInFlight();
  const inFlightHKD = ['HKD', 'USD', 'CNY']
    .reduce((s, c) => s + convertToHKD(projectInFlight[c] || 0, c), 0);
  const cashAvailableHKD = Math.max(0, p.availableHKD - inFlightHKD);

  // 法币异常行：冻结 / 认购在途 / 委托账户，只在 >0 时出现（为 0 的项不占字）。
  const fiatParts = [
    { key: 'frozen', label: t('冻结'), value: p.frozenHKD },
    { key: 'inflight', label: t('认购在途'), value: inFlightHKD },
    ...(mandateActive ? [{ key: 'mandate', label: t('委托账户'), value: mandate.portfolio.totalHKD }] : []),
  ].filter((s) => s.value > 0);

  // 数币行：按折合金额降序，只给币种 + 数量 + 折合金额。
  const cryptoRows = crypto ? [...crypto.rows].sort((a, b) => b.hkd - a.hkd) : [];

  // 2026-12-10：加「全部」分段，汇总法币 + 数币（都折 HKD）。
  // 没有数币余额时不排「全部」——它与「法币」读的是同一份数据，点下去全都不变，
  // 会被读成「点了没反应」（用户标注）。
  const cryptoTotalHKD = crypto ? crypto.totalHKD : 0;
  const hasCryptoBalance = cryptoTotalHKD > 0;
  const defaultTab = cashTotalHKD > 0 && hasCryptoBalance
    ? 'all'
    : (cashTotalHKD === 0 && crypto ? 'crypto' : 'fiat');
  // 选过「全部」但数币已清零（卖光 / 未签协议）时回落默认签：
  // 否则三枚只剩两枚，没有任何一枚是选中态。
  const tab = cryptoHidden
    ? defaultTab
    : (!tabPref || (tabPref === 'all' && !hasCryptoBalance) ? defaultTab : tabPref);
  const isAll = tab === 'all';
  const isCrypto = tab === 'crypto';
  const assetTabs = [
    ...(hasCryptoBalance ? [{ key: 'all', label: t('全部') }] : []),
    { key: 'fiat', label: t('法币') },
    ...(cryptoHidden ? [] : [{ key: 'crypto', label: t('数币') }]),
  ];
  const total = isAll ? cashTotalHKD + cryptoTotalHKD : isCrypto ? cryptoTotalHKD : cashTotalHKD;
  // 「全部」标签与 PRD §5.5（两签不合并成「总资产」）对齐：写「合计」不写「总资产」。
  const heroLabel = t(isAll ? '合计（折合 HKD）' : isCrypto ? '数币总额（折合 HKD）' : '资金总额（折合 HKD）');

  const mask = '••••';
  const pledgeLocked = isFeatureLocked('pledge');
  // 数币兑换（2026-12-14 收进金刚区）：原先是一行没有样式的裸文字（.asset-linkbtn 在样式表里
  // 从未定义过），后来又一度单独做成一张卡——两层结构都不成立。现在与换汇、闲置资金同列。
  const convertEntry = featureEntry('convert', '#convert');

  // 8 项宫格，4×2：入金 / 出金不在这里，单独一行主行动。
  // 顺序（2026-12-14 定）：现金与兑换三项前置，账户与记录类顺移，锁定项始终殿后。
  // 数币兑换两处条件：功能 hidden 时入口为 null（不渲染），数币未开通时也没有可兑资产。
  const gridItems = [
    { key: 'sweep', Icon: Coins, label: t('闲置资金'), tone: 'teal', hash: '#idle-cash' },
    {
      key: 'convert',
      Icon: Bitcoin,
      label: t('数币兑换'),
      tone: 'sky',
      hash: convertEntry?.hash,
      locked: !!convertEntry?.locked,
      hidden: !convertEntry || !crypto,
    },
    { key: 'fx', Icon: Banknote, label: t('换汇'), tone: 'blue', hash: '#exchange' },
    { key: 'tx', Icon: History, label: t('资金明细'), tone: 'blue', hash: '#transactions' },
    { key: 'cards', Icon: CreditCard, label: t('银行户口'), tone: 'teal', hash: '#bank-cards' },
    { key: 'stmt', Icon: FileText, label: t('单据中心'), tone: 'indigo', hash: '#fund-statements' },
    { key: 'cal', Icon: CalendarDays, label: t('日历'), tone: 'sky', hash: '#calendar/cash/asset' },
    {
      key: 'pledge',
      Icon: Lock,
      label: t('质押额度'),
      tone: 'indigo',
      hash: pledgeLocked ? '#coming-soon/pledge' : '#pledge',
      locked: pledgeLocked,
    },
  ];
  const tiles = gridItems.filter((it) => !it.hidden);

  return (
    <div className="hb-app asset-overview-page">
      <div className="hb-page">
        <div className="asset-top">
          <h1 className="hb-display">{t('资金')}</h1>
        </div>

        {/* PI 标记（2026-12-10 精简）：句子移出首页，只留一枚小标记；完整说明在 aria 与目标页 */}
        {piHint ? (
          <button
            type="button"
            className="hb-asset-pi-hint hb-asset-pi-hint--mini"
            aria-label={piHint.aria}
            onClick={() => navigate(piHint.target)}
          >
            <Lock size={12} aria-hidden="true" />
            <span>{piHint.label}</span>
            <ChevronRight size={13} className="hb-asset-pi-go" aria-hidden="true" />
          </button>
        ) : null}

        <section className="asset-bal">
          <div className="asset-tools">
            <div className={`asset-tabs asset-tabs--${assetTabs.length}`} role="tablist">
              {assetTabs.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.key}
                  onClick={() => setTab(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {total > 0 ? (
              <button
                type="button"
                className="asset-eye"
                aria-label={hidden ? t('显示金额') : t('隐藏金额')}
                aria-pressed={hidden}
                onClick={() => setHidden(v => !v)}
              >
                {hidden ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            ) : null}
          </div>

          {isCrypto && !crypto ? (
            <div className="asset-crypto-empty">
              <span>{cryptoLocked ? t('数字资产托管尚未开放') : t('尚未开通')}</span>
              {!cryptoLocked ? (
                <div style={{ marginTop: 14 }}>
                  <HbButton onClick={() => setGateOpen(true)}>{t('开通数字资产账户')}</HbButton>
                </div>
              ) : null}
            </div>
          ) : total === 0 ? (
            <div className="asset-zero">
              <span className="asset-zero-k">{t(isCrypto ? '还没有数币余额' : '还没有资金余额')}</span>
              <span className="asset-zero-p">
                {t(isCrypto ? '充值后即可显示余额与估值。' : '入金后即可开始配置，资金构成会在这里显示。')}
              </span>
            </div>
          ) : (
            <div className="asset-money">
              <span className="asset-money-bar" aria-hidden="true" />
              <span className="asset-money-k">{heroLabel}</span>
              <strong className="asset-money-v">{hidden ? mask : formatMoney(total)}</strong>

              {isCrypto ? (
                <div className="asset-coins">
                  {/* 三栏表头（2026-12-15 效果稿 V1）：幣種 / 數量 / 折合 HKD 各对一栏，
                      與行共用同一网格，数量起點與右列右緣都對齊；右欄折合數讓行加總回上面的總額。 */}
                  <div className="asset-coin-head">
                    <span>{t('币种')}</span>
                    <span>{t('数量')}</span>
                    <span className="is-r">{t('折合 HKD')}</span>
                  </div>
                  {cryptoRows.map((r) => (
                    <div key={r.code} className="asset-coin-row">
                      <span className="asset-coin-code">{r.code}</span>
                      <span className="asset-coin-qty">
                        {hidden ? mask : fmtCryptoExact(r.code, r.total)}
                      </span>
                      <span className="asset-coin-hkd">
                        {hidden ? mask : formatMoney(r.hkd)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : isAll ? (
                <div className="asset-money-sub">
                  <span>{t('法币')} <b>{hidden ? mask : formatMoney(cashTotalHKD)}</b></span>
                  <span>{t('数币')} <b>{hidden ? mask : formatMoney(cryptoTotalHKD)}</b></span>
                </div>
              ) : (
                <div className="asset-money-sub">
                  <span>{t('可用')} <b>{hidden ? mask : formatMoney(cashAvailableHKD)}</b></span>
                </div>
              )}

              {!isCrypto && fiatParts.length > 0 ? (
                <button
                  type="button"
                  className="asset-money-ex"
                  onClick={() => navigate('#transactions')}
                >
                  <span className="asset-money-ex-items">
                    {fiatParts.map((s) => (
                      <span key={s.key}>
                        {s.label} <b>{hidden ? mask : formatMoney(s.value)}</b>
                      </span>
                    ))}
                  </span>
                  <ChevronRight size={14} className="asset-money-ex-go" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          )}
        </section>

        {isAll ? (
          <>
            <div className="hb-btnrow asset-cta">
              <HbButton onClick={() => navigate('#fund-operation/deposit')}>{t('入金')}</HbButton>
              <HbButton
                variant="outline"
                disabled={cashTotalHKD === 0}
                onClick={() => navigate('#fund-operation/withdraw')}
              >
                {t('出金')}
              </HbButton>
            </div>
          </>
        ) : isCrypto ? (
          crypto ? (
            <div className="hb-btnrow asset-cta">
              <HbButton onClick={() => navigate('#crypto-deposit')}>{t('充币')}</HbButton>
              <HbButton
                variant="outline"
                disabled={crypto.totalHKD === 0}
                onClick={() => navigate('#crypto-withdraw')}
              >
                {t('提币')}
              </HbButton>
            </div>
          ) : null
        ) : (
          <div className="hb-btnrow asset-cta">
            <HbButton onClick={() => navigate('#fund-operation/deposit')}>{t('入金')}</HbButton>
            <HbButton
              variant="outline"
              disabled={cashTotalHKD === 0}
              onClick={() => navigate('#fund-operation/withdraw')}
            >
              {t('出金')}
            </HbButton>
          </div>
        )}

        <div className="asset-grid">
          {tiles.map(({ key, Icon, label, tone, hash, locked }) => (
            <button
              key={key}
              type="button"
              className={`asset-tile asset-tile--${tone}${locked ? ' is-locked' : ''}`}
              aria-label={locked ? `${label}，${t('即将上线')}` : undefined}
              onClick={() => navigate(hash)}
            >
              <span className="asset-tile-ico">
                <Icon size={18} />
                {locked && (
                  <i className="asset-lock-i" aria-hidden="true"><Lock size={8} /></i>
                )}
              </span>
              <span className="asset-tile-t">{label}</span>
            </button>
          ))}
        </div>
      </div>
      {gateOpen ? (
        <ServiceGate
          onClose={() => setGateOpen(false)}
          onAgreed={() => { setGateOpen(false); setTab('crypto'); }}
        />
      ) : null}
    </div>
  );
}
