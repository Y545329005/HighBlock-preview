// 首页（2026-12-14 · 双格运营位；2026-12-15 移除待确权条）
//
// 首页只回答一件事：我的钱怎么样、下一步做什么。
// 四段：资产卡 → 双格运营位 → 快捷（下方 RWA 服务行）→ 全部档案出口。
// 待确权条已从首页移除（2026-12-15 用户拍板）：待确权订单在财富页持仓列表里有胶囊与已冻结金额可查。
//
// 三条不能破的规则：
// 1. 双格只放两条「性质不同」的内容（时间敏感 × 可行动），选品在 lib/homeOps.js；
//    页面不做资格判断——非 PI / 游客拿到的就是公开层内容，不会出现「可认购」。
// 2. 推荐档案段与浅金「一件事」条不在这里：双格已经是唯一推荐位，
//    再加第二个就是三个推荐互相稀释（2026-12-14 定）。
// 3. 资产恒等式：首页「平台资产」= 资产总览页 = 现金 + 基金 + 项目持仓。
//    数据只走 getPlatformTotalHKD / getFundPortfolio，不在这里自己加。
import {
  ArrowDownToLine, ChevronRight, FileSignature, FolderOpen,
  Headphones, Landmark, MessageCircle, Repeat, UserRound,
} from 'lucide-react';
import EnvSwitch from '../components/EnvSwitch';
import AuthNudge from '../components/AuthNudge';
import {
  KYC_STATUS, contentText, currentUser, formatMoney,
  getFundPortfolio, getLiveProjects,
  getPlatformOverview, getPlatformTotalHKD, projectTitle,
} from '../mock/data';
import { getHomeOps } from '../lib/homeOps';
import { featureEntry } from '../mock/features';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

function monthDay(dateStr, t, lang) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!m || !d) return '';
  if (lang === 'en') {
    return new Date(y || 2026, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return `${m}${t('月')}${d}${t('日')}`;
}

function OpsCard({ card, navigate, t, lang }) {
  let title = '';
  let meta = '';
  let image = '';
  let tag = '';
  let href = '';

  if (card.kind === 'event') {
    const e = card.event;
    title = t(e.title);
    meta = [monthDay(e.date, t, lang), e.time, t(e.type === 'online' ? '线上' : '线下')]
      .filter(Boolean).join(' · ');
    image = e.coverImage || '';
    tag = t('路演');
    href = `#event/${e.id}`;
  } else if (card.kind === 'project') {
    const p = card.project;
    title = projectTitle(p, lang);
    meta = [t(p.sector), t(card.status === 'open' ? '可认购' : '额度已满')]
      .filter(Boolean).join(' · ');
    image = p.coverImage || '';
    tag = t('认购');
    href = `#project/${p.id}`;
  } else {
    const n = card.insight;
    title = contentText(n.title, lang);
    meta = [n.date, t(n.sectors?.[0] || '研究')].filter(Boolean).join(' · ');
    tag = t('研究');
    href = `#insight/${n.id}`;
  }

  return (
    <button
      type="button"
      className="hb-ops-card"
      onClick={() => navigate(href)}
      aria-label={`${tag} · ${title}`}
    >
      <span className="hb-ops-media">
        {image ? <img src={image} alt="" loading="lazy" decoding="async" /> : null}
        {!image ? <span className="hb-ops-fallback" aria-hidden="true">{t('研究')}</span> : null}
        <span className="hb-ops-tag">{tag}</span>
        <span className="hb-ops-name">{title}</span>
      </span>
      <span className="hb-ops-meta">{meta}</span>
    </button>
  );
}

export default function Home({ navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const user = currentUser;
  const kycOk = isLoggedIn && user.kyc_status === KYC_STATUS.APPROVED;

  const ops = getHomeOps({ isLoggedIn, userId: user.id });
  // 游客 / KYC 未过不读账户数据：模块单例里躺着 u1 的钱包与订单，
  // 读了不渲染也算越权读取（2026-12-03 的同类事故）。
  const pf = kycOk ? getFundPortfolio(user.id) : null;
  const total = kycOk ? getPlatformTotalHKD(user.id) : 0;
  const pnl = kycOk ? getPlatformOverview(user.id).pnl : 0;
  const cash = pf ? pf.cashHKD : 0;
  const hold = Math.max(0, total - cash);

  const projectCount = getLiveProjects().length;

  // RWA 服務入口（2026-12-15）：不進雙格（時間敏感 × 可行動）也不進快捷 4 格（高頻賬戶動作），
  // 掛在快捷之後、全部項目之前的一條服務行；游客 / 未認證分支同一相對位置（雙格之後、聲明之前）。
  // 三態讀同一枚 featureEntry：hidden 不渲染；locked 落 coming-soon 鎖頁；live 走 #rwa。
  const rwaEntry = featureEntry('rwa', '#rwa');

  const now = new Date();
  const dateText = lang === 'en'
    ? now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : `${now.getMonth() + 1}${t('月')}${now.getDate()}${t('日')}`;

  return (
    <div className="hb-app">
      <div className="hb-page">
        {/* 全局工具行（2026-12-15 从探索页头迁来，方案 A）：头像 → 我的、
            投资 / Web3 环境切换、在线客服 / 游客立即咨询；下方才是问候与资产。 */}
        <div className="hb-home-tools">
          <div className="hb-disc-side">
            <button
              type="button"
              className="hb-headbtn hb-disc-me"
              onClick={() => navigate('#profile')}
              aria-label={t('我的')}
            >
              <UserRound size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
          <EnvSwitch
            active="invest"
            onInvest={() => navigate('#home')}
            onWeb3={() => navigate('#wallet')}
            onWeb3Intent={() => { import('./wallet/WalletApp'); }}
          />
          <div className="hb-disc-side hb-disc-side--end">
            {isLoggedIn ? (
              <button
                type="button"
                className="hb-headbtn"
                onClick={() => navigate('#support')}
                aria-label={t('在线客服')}
              >
                <Headphones size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            ) : (
              <a className="hb-consult-pill" href="#consult">
                <MessageCircle size={15} strokeWidth={2} aria-hidden="true" />
                {t('立即咨询')}
              </a>
            )}
          </div>
        </div>

        <header className="hb-home-head">
          <div>
            <h1 className="hb-home-hi">{t('您好')}</h1>
            <p className="hb-home-date">{dateText}</p>
          </div>
        </header>

        {kycOk ? (
          <>
            <section className="hb-pfolio hb-home-hero" aria-label={t('平台资产（HKD）')}>
              <span className="hb-home-hero-rule" aria-hidden="true" />
              <span className="hb-pfolio-k">{t('平台资产（HKD）')}</span>
              <div className="hb-pfolio-v">{formatMoney(total)}</div>
              {Math.abs(pnl) >= 0.005 ? (
                <div className={`hb-home-pnl${pnl < 0 ? ' is-down' : ''}`}>
                  {`${t('累计收益')} ${pnl < 0 ? '-' : '+'}${formatMoney(Math.abs(pnl))}`}
                </div>
              ) : null}
              {total === 0 ? (
                <div className="hb-home-hero-sub">{t('项目与基金认购完成后，份额会显示在这里')}</div>
              ) : (
                <div className="hb-home-hero-foot">
                  <span>{`${t('现金')} ${formatMoney(cash)}`}</span>
                  <button type="button" onClick={() => navigate('#wealth-overview')}>
                    {`${t('持仓')} ${formatMoney(hold)}`}
                    <ChevronRight size={13} aria-hidden="true" />
                  </button>
                </div>
              )}
            </section>

            {/* 认证进度条（2026-12-15 从探索页头迁来）：首页已有认证/登录卡片的
                非 KYC / 游客分支不重复渲染，这里只补 KYC 已过的 PI 认证触点。 */}
            <AuthNudge navigate={navigate} isLoggedIn={isLoggedIn} />

            {ops.cards.length ? (
              <section className={`hb-home-ops${ops.cards.length === 1 ? ' is-single' : ''}`}>
                {ops.cards.map((card) => (
                  <OpsCard key={card.key} card={card} navigate={navigate} t={t} lang={lang} />
                ))}
              </section>
            ) : null}

            <div className="asset-grid hb-home-quick">
              <button type="button" className="asset-tile asset-tile--teal" onClick={() => navigate('#fund-operation/deposit')}>
                <span className="asset-tile-ico"><ArrowDownToLine size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('入金')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--blue" onClick={() => navigate('#projects')}>
                <span className="asset-tile-ico"><FileSignature size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('认购')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--sky" onClick={() => navigate('#exchange')}>
                <span className="asset-tile-ico"><Repeat size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('兑换')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--indigo" onClick={() => navigate('#documents')}>
                <span className="asset-tile-ico"><FolderOpen size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('文件中心')}</span>
              </button>
            </div>

            {rwaEntry ? (
              <button type="button" className="hb-home-rwa" onClick={() => navigate(rwaEntry.hash)}>
                <span className="hb-home-rwa-ic" aria-hidden="true"><Landmark size={17} strokeWidth={1.8} /></span>
                <span className="hb-home-rwa-txt">
                  <b>{t('RWA 代币化')}</b>
                  <small>{t('代币化路径咨询与机构对接')}</small>
                </span>
                <ChevronRight size={15} aria-hidden="true" className="hb-home-rwa-ch" />
              </button>
            ) : null}

            <button type="button" className="hb-home-all" onClick={() => navigate('#projects')}>
              {t('全部项目')}
              <span>{projectCount}</span>
              <ChevronRight size={15} aria-hidden="true" />
            </button>
          </>
        ) : (
          <>
            <div className="hb-home-guest">
              <h2>{isLoggedIn ? t('完成身份认证后，即可查看资产与认购。') : t('专业投资者的私募市场档案')}</h2>
              {!isLoggedIn ? (
                <p>{t('投资研究档案、路演与研究观点；份额与条款仅向已认证的专业投资者展示。')}</p>
              ) : null}
              <div className="hb-home-guest-cta">
                {isLoggedIn ? (
                  <a className="is-primary" href="#personal-info">{t('去认证')}</a>
                ) : (
                  <>
                    <a className="is-primary" href="#login">{t('登录')}</a>
                    <a className="is-ghost" href="#register">{t('注册')}</a>
                  </>
                )}
              </div>
            </div>

            {ops.cards.length ? (
              <section className={`hb-home-ops${ops.cards.length === 1 ? ' is-single' : ''}`}>
                {ops.cards.map((card) => (
                  <OpsCard key={card.key} card={card} navigate={navigate} t={t} lang={lang} />
                ))}
              </section>
            ) : null}

            {rwaEntry ? (
              <button type="button" className="hb-home-rwa" onClick={() => navigate(rwaEntry.hash)}>
                <span className="hb-home-rwa-ic" aria-hidden="true"><Landmark size={17} strokeWidth={1.8} /></span>
                <span className="hb-home-rwa-txt">
                  <b>{t('RWA 代币化')}</b>
                  <small>{t('代币化路径咨询与机构对接')}</small>
                </span>
                <ChevronRight size={15} aria-hidden="true" className="hb-home-rwa-ch" />
              </button>
            ) : null}

            <p className="hb-home-disc">
              {t('过往项目资料仅供一般参考，不构成任何投资产品的要约、招揽或投资建议。')}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
