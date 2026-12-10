import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowLeftRight, BookUser, History } from 'lucide-react';
import {
  KYC_STATUS, cryptoModuleEnabled, cryptoPortfolioOf, cryptoChains, cryptoLockedUntil,
  currentUser, sweepCryptoUnlocks, formatExactAmount, cryptoTimeLeft,
} from '../mock/data';
import { useLang } from '../i18n';
import { CryptoAssetIcon, fmtCryptoExact, fmtTimeLeft } from '../components/CryptoBits';
import EnvSwitch from '../components/EnvSwitch';
import { providerName } from '../mock/services';
import { featureEntry } from '../mock/features';
import { HbButton, HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 数字资产（2026-12-03 按新基座重排）
//
// 这一页只回答三个问题：一共值多少、每一种币有多少且能不能提、下一步去哪。
// 两处口径是这次重排的核心：
//   1. 汇率是「行」的属性，不是「页」的属性——折合数是数量 × 该币汇率算出来的，
//      把几枚币的汇率串成一句，币种一多就无法读，也无法一眼验算；
//   2. 动作分三档：充币（实心）/ 提币（描边）/ 地址簿·记录（浅底块）。
//      地址簿是提现的前置条件，记录是核对入口，都不该跟资金动作等重。
//
// 页尾不写服务边界（不计入基金资产、不能申购、托管主体、估值仅供参考）：
// 那是产品定义与合规口径，由服务确认页与客户经理承担，页面不替业务下结论。

const shortStamp = (stamp) => String(stamp || '').slice(5, 16);

// 网络标准：BTC 的 standard 与代码同名，省掉「Bitcoin · BTC」这种重复
function networkLabelOf(row) {
  const standards = (row.chainIds || [])
    .map((id) => cryptoChains[id] && cryptoChains[id].standard)
    .filter(Boolean);
  const uniq = [...new Set(standards)].filter((s) => s !== row.code);
  return uniq.length ? `${row.name} · ${uniq.join(' / ')}` : row.name;
}

export default function CryptoWallet({ navigate, goBack, preview = false }) {
  const { t, lang } = useLang();
  const convertEntry = featureEntry('convert', '#convert');
  const [showAll, setShowAll] = useState(false);
  const [, setTick] = useState(0);
  const kycOk = currentUser.kyc_status === KYC_STATUS.APPROVED;

  // T+1 到期释放要写回余额；写完必须触发一次重渲染，否则首屏仍显示旧的 locked。
  // preview（2026-12-06 锁态透出）：页面只是垫在磨砂层下的说明物，不得改余额。
  useEffect(() => {
    if (preview) return;
    sweepCryptoUnlocks();
    setTick((n) => n + 1);
  }, [preview]);

  if (!cryptoModuleEnabled) {
    return (
      <div className="hb-app">
        <div className="hb-detailbar hb-detailbar--center">
          <button className="hb-back" onClick={() => goBack('#asset')} aria-label={t('返回')}><ArrowLeft size={20} /></button>
          <span className="hb-detailbar-title">{t('数字资产')}</span>
        </div>
        <div className="hb-page">
          <HbEmpty title={t('数字资产模块未开放')} />
        </div>
      </div>
    );
  }

  const p = cryptoPortfolioOf();
  const rows = p.rows;
  // 币种会随托管开放范围增加：超过 5 种先收一轮，展开仍在本页（没有第二个落点，不做假链接）
  const PREVIEW = 5;
  const visible = showAll ? rows : rows.slice(0, PREVIEW);

  return (
    <div className="hb-app">
      <div className="hb-page">
        {/* 托管根页与探索共用同一枚环境胶囊（2026-12-06）：Web3 选中、没有返回箭头；
            点「投资」走导航栈回进入前那一页，深链才落 #projects。 */}
        <div className="hb-envhead">
          <EnvSwitch
            active="web3"
            onInvest={() => goBack('#projects')}
            onWeb3={() => {}}
          />
        </div>
        <h1 className="hb-display hb-cw-title">{t('数字资产')}</h1>

        <div className="hb-cw-hero">
          <div className="hb-cw-hero-top">
            <span className="hb-cw-hero-label">{t('总估值 · 折合 HKD')}</span>
            <span className="hb-cw-hero-time">{shortStamp(p.updatedAt)}</span>
          </div>
          <div className="hb-cw-total">{formatExactAmount(p.totalHKD)}</div>
          {/* 账户身份（2026-12-04）：数字资产是托管账户，用户要知道钱由谁保管。
              不是服务边界套话——它回答「这是谁的账户、谁在保管」。 */}
          <p className="hb-cw-account">
            {t('子账户')} · {t('由 {entity} 保管').replace('{entity}', providerName(lang))}
          </p>
        </div>

        {!kycOk && (
          <div className="hb-cw-gate">
            <span>{t('完成身份认证后可充币与提币')}</span>
            <button className="hb-textact" onClick={() => navigate('#kyc-start')}>
              {t('去认证')}<span aria-hidden="true">›</span>
            </button>
          </div>
        )}

        <div className="hb-btnrow hb-cw-acts">
          <HbButton onClick={() => navigate('#crypto-deposit')} disabled={!kycOk}>{t('充币')}</HbButton>
          <HbButton variant="outline" onClick={() => navigate('#crypto-withdraw')} disabled={!kycOk}>{t('提币')}</HbButton>
        </div>
        <div className="hb-btnrow hb-cw-chips">
          <button className="hb-cw-chip" onClick={() => navigate('#crypto-addresses')} disabled={!kycOk}>
            <BookUser size={14} aria-hidden="true" />{t('地址簿')}
          </button>
          {convertEntry ? (
            <button className="hb-cw-chip" onClick={() => navigate(convertEntry.hash)}>
              <ArrowLeftRight size={14} aria-hidden="true" />{t('数币兑换')}
            </button>
          ) : null}
          <button className="hb-cw-chip" onClick={() => navigate('#crypto-records')}>
            <History size={14} aria-hidden="true" />{t('记录')}
          </button>
        </div>
        {kycOk && <p className="hb-cw-cap">{t('提币由运营人工处理，地址须先审核并冷却 24 小时。')}</p>}

        <div className="hb-sectionhead hb-cw-sec">
          <h2>{t('持仓')}</h2>
          <small>{t('{n} 种资产').replace('{n}', String(rows.length))}</small>
        </div>

        {rows.length === 0 ? (
          <HbEmpty title={t('暂无数字资产')}>
            <p className="hb-cw-emptyhint">{t('充币到账后会在这里显示余额与可提金额。')}</p>
            <HbButton onClick={() => navigate('#crypto-deposit')} disabled={!kycOk}>{t('去充币')}</HbButton>
          </HbEmpty>
        ) : (
          <div className="hb-cw-assets">
            {visible.map((r) => {
              const until = r.locked > 0 ? cryptoLockedUntil(r.code) : null;
              const left = until ? cryptoTimeLeft(until) : null;
              return (
                <div key={r.code} className="hb-cw-asset">
                  <CryptoAssetIcon asset={r} size={34} />
                  <div className="hb-cw-asset-main">
                    <span className="hb-cw-asset-code">{r.code}</span>
                    <span className="hb-cw-asset-name">{networkLabelOf(r)}</span>
                  </div>
                  <div className="hb-cw-asset-num">
                    <span className="hb-cw-asset-qty">{fmtCryptoExact(r.code, r.total)}</span>
                    <span className="hb-cw-asset-hkd">≈ HK$ {formatExactAmount(r.hkd)}</span>
                    <span className="hb-cw-asset-rate">
                      {t('1 {code} = {rate}').replace('{code}', r.code).replace('{rate}', formatExactAmount(r.hkdRate))}
                    </span>
                  </div>
                  <div className="hb-cw-asset-states">
                    <span>{t('可提')} <b>{fmtCryptoExact(r.code, r.available)}</b></span>
                    {r.locked > 0 && (
                      <span className="is-warn">
                        {t('待解锁')} <b>{fmtCryptoExact(r.code, r.locked)}</b>
                        {left && !left.expired && (
                          <> · {t('约 {time}后').replace('{time}', fmtTimeLeft(left, t))}</>
                        )}
                      </span>
                    )}
                    {r.frozen > 0 && (
                      <span className="is-info">{t('处理中')} <b>{fmtCryptoExact(r.code, r.frozen)}</b></span>
                    )}
                  </div>
                </div>
              );
            })}
            {!showAll && rows.length > PREVIEW && (
              <button className="hb-cw-more" onClick={() => setShowAll(true)}>
                {t('查看全部持仓')} {rows.length}<span aria-hidden="true">›</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
