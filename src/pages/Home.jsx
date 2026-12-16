// 首页（2026-12-15 终版 · 快捷 8 格 / Banner 轮播 / 平台公告）
//
// 首页只回答一件事：我的钱怎么样、下一步做什么。
// 五段：资产卡 → 双格运营位 → 快捷 8 格 → Banner 轮播 → 平台公告（低频后置，仅登录）。
// 快捷 8 格（2026-12-15 业务拍板，2×4 复用资金页宫格）：基金 / 项目 / 路演 / 研究 +
//   入金 / 预约会面 / 投后简报 / 文件中心——业务要的是「首页给功能引流」，重复路径也保留。
//   （2026-12-15：金刚区中文 ≤4 字、单行；「预约客户经理」6 字在 320 会折行，改用香港用语「预约会面」）
// Banner（2026-12-15，二改 3:1）：RWA 代币化 + 投资移民配套两张轮播，读 featureEntry 三态。
// 公告条（2026-12-15 二改）：只放平台公告（data.js platformAnnouncements ← broadcastLogs 全员已发送），
//   不含个人收件箱；点击打开平台公告面板。个人通知未读数挂左上「我的」头像角标。
// 日期（2026-12-15 二改移除）与底部「全部项目」（快捷已有「项目」）不再渲染；
// 资产卡去掉现金/持仓行，整卡入口 → #wealth-overview。
// 待确权条已从首页移除（2026-12-15 用户拍板）：待确权订单在财富页持仓列表里有胶囊与已冻结金额可查。
//
// 三条不能破的规则：
// 1. 双格只放两条「性质不同」的内容（时间敏感 × 可行动），选品在 lib/homeOps.js；
//    页面不做资格判断——非 PI / 游客拿到的就是公开层内容，不会出现「可认购」。
// 2. 推荐档案段与浅金「一件事」条不在这里：双格已经是唯一推荐位，
//    再加第二个就是三个推荐互相稀释（2026-12-14 定）。
// 3. 资产恒等式：首页「平台资产」= 资产总览页 = 现金 + 基金 + 项目持仓。
//    数据只走 getPlatformTotalHKD / getPlatformOverview，不在这里自己加。
import { useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine, Briefcase, CalendarDays, ChevronRight, FileText, FolderOpen,
  Headphones, Megaphone, MessageCircle, Newspaper, TrendingUp, UserRound,
} from 'lucide-react';
import EnvSwitch from '../components/EnvSwitch';
import AuthNudge from '../components/AuthNudge';
import {
  KYC_STATUS, contentText, currentUser, formatMoney,
  getPlatformOverview, getPlatformTotalHKD, platformAnnouncements, projectTitle, unreadNotificationsOf,
} from '../mock/data';
import { getHomeOps } from '../lib/homeOps';
import { featureEntry } from '../mock/features';
import { HbSheet } from '../ui/components';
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

// 平台公告条（2026-12-15 二改）：仅登录态，低频后置在 Banner 之后。
// 数据是平台公告（broadcastLogs 全员已发送），与个人通知收件箱分开；点击打开公告面板。
function AnnouncementBar({ item, onOpen, t }) {
  if (!item) return null;
  return (
    <button
      type="button"
      className="hb-home-notice"
      onClick={onOpen}
      aria-label={`${t('公告')} ${t(item.title)}`}
    >
      <span className="hb-home-notice-tag">
        <Megaphone size={12} strokeWidth={2} aria-hidden="true" />
        {t('公告')}
      </span>
      <span className="hb-home-notice-txt">{t(item.title)}</span>
      <span className="hb-home-notice-go" aria-hidden="true">
        <ChevronRight size={14} strokeWidth={2.2} />
      </span>
    </button>
  );
}

// 首页服务 Banner（2026-12-15）：替换原 RWA 服务行，RWA 代币化 + 投资移民配套两张轮播。
// 三态读 featureEntry：hidden 不进；locked 走 coming-soon；live 走真实路由。
// 只剩一个功能时渲染单张静态 Banner（不自动、无圆点）；两个都不可用整块不渲染。
function HomeBanner({ navigate, t }) {
  const rwa = featureEntry('rwa', '#rwa');
  const cies = featureEntry('cies', '#cies');
  const slides = [];
  if (rwa) {
    slides.push({
      key: 'rwa', hash: rwa.hash, title: t('RWA 代币化'),
      sub: t('代币化路径咨询与机构对接'), cta: t('了解服务'),
      image: 'images/home/banner-rwa.jpg',
    });
  }
  if (cies) {
    slides.push({
      key: 'cies', hash: cies.hash, title: t('投资移民配套'),
      sub: t('平台资产与交易证明'), cta: t('了解详情'),
      image: 'images/home/banner-cies.jpg',
    });
  }
  const count = slides.length;
  const [rawIdx, setRawIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const releaseRef = useRef(null);
  const swipeRef = useRef({ x: 0, y: 0, active: false, swiped: false });
  const idx = count ? rawIdx % count : 0;

  // 自动轮播约 5 秒；prefers-reduced-motion 时不动；页面隐藏时跳过。
  useEffect(() => {
    if (count < 2) return undefined;
    if (typeof window !== 'undefined' && window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = setInterval(() => {
      if (!pausedRef.current && !document.hidden) setRawIdx((i) => (i + 1) % count);
    }, 5000);
    return () => clearInterval(timer);
  }, [count]);

  useEffect(() => () => {
    if (releaseRef.current) clearTimeout(releaseRef.current);
  }, []);

  if (!count) return null;

  const hold = () => {
    pausedRef.current = true;
    setPaused(true);
    if (releaseRef.current) clearTimeout(releaseRef.current);
    releaseRef.current = setTimeout(() => {
      pausedRef.current = false;
      setPaused(false);
    }, 4000);
  };
  const goTo = (i) => setRawIdx(((i % count) + count) % count);
  const onPointerDown = (e) => {
    swipeRef.current = { x: e.clientX, y: e.clientY, active: true, swiped: false };
    pausedRef.current = true;
  };
  const onPointerUp = (e) => {
    const start = swipeRef.current;
    if (!start.active) return;
    start.active = false;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) {
      start.swiped = true;
      goTo(idx + (dx < 0 ? 1 : -1));
      setTimeout(() => { swipeRef.current.swiped = false; }, 80);
    }
    hold();
  };
  const onPointerCancel = () => {
    swipeRef.current.active = false;
    pausedRef.current = false;
    setPaused(false);
  };
  const onSlideClick = (hash) => {
    if (swipeRef.current.swiped) return;
    navigate(hash);
  };

  return (
    <section
      className={`hb-home-banner${count === 1 ? ' is-single' : ''}${paused ? ' is-paused' : ''}`}
      role="region"
      aria-roledescription="carousel"
      aria-label={t('服务推介')}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <div className="hb-home-banner-track" style={{ transform: `translateX(-${idx * 100}%)` }}>
        {slides.map((s) => (
          <button
            key={s.key}
            type="button"
            className="hb-home-banner-slide"
            onClick={() => onSlideClick(s.hash)}
            aria-label={`${s.title} · ${s.sub}`}
          >
            <img className="hb-home-banner-img" src={s.image} alt="" loading="lazy" decoding="async" draggable="false" />
            <span className="hb-home-banner-shade" aria-hidden="true" />
            <span className="hb-home-banner-copy">
              <span className="hb-home-banner-title">{s.title}</span>
              <span className="hb-home-banner-sub">{s.sub}</span>
              <span className="hb-home-banner-cta">{s.cta}<ChevronRight size={13} aria-hidden="true" /></span>
            </span>
          </button>
        ))}
      </div>
      {count > 1 ? (
        <div className="hb-home-banner-dots" role="tablist" aria-label={t('服务推介')}>
          {slides.map((s, i) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={i === idx}
              aria-label={`${t('切换至')} ${s.title}`}
              className={`hb-home-banner-dot${i === idx ? ' on' : ''}`}
              onClick={(e) => { e.stopPropagation(); goTo(i); hold(); }}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function OpsCard({ card, navigate, t, lang }) {
  let title = '';
  let when = '';
  let image = '';
  let tag = '';
  let tagWait = false;
  let href = '';

  if (card.kind === 'event') {
    const e = card.event;
    title = t(e.title);
    when = monthDay(e.date, t, lang);
    image = e.coverImage || '';
    tag = t('路演');
    href = `#event/${e.id}`;
  } else if (card.kind === 'project') {
    const p = card.project;
    title = projectTitle(p, lang);
    image = p.coverImage || '';
    // 2026-12-15 二改：下方说明行移除后，可认购 / 额度已满直接上封面左上标签
    // （原标签是泛化的「认购」，读者分不出可行动性）。
    tag = t(card.status === 'open' ? '可认购' : '额度已满');
    tagWait = card.status !== 'open';
    href = `#project/${p.id}`;
  } else {
    const n = card.insight;
    title = contentText(n.title, lang);
    when = monthDay(n.date, t, lang);
    tag = t('研究');
    href = `#insight/${n.id}`;
  }

  return (
    <button
      type="button"
      className="hb-ops-card"
      onClick={() => navigate(href)}
      aria-label={`${tag}${when ? ` · ${when}` : ''} · ${title}`}
    >
      <span className="hb-ops-media">
        {image ? <img src={image} alt="" loading="lazy" decoding="async" /> : null}
        {!image ? <span className="hb-ops-fallback" aria-hidden="true">{t('研究')}</span> : null}
        <span className={`hb-ops-tag${tagWait ? ' is-wait' : ''}`}>{tag}</span>
        {when ? <span className="hb-ops-when">{when}</span> : null}
        <span className="hb-ops-name">{title}</span>
      </span>
    </button>
  );
}

export default function Home({ navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const walletEntry = featureEntry('wallet', '#wallet');
  const user = currentUser;
  const kycOk = isLoggedIn && user.kyc_status === KYC_STATUS.APPROVED;
  const [annOpen, setAnnOpen] = useState(false);

  const ops = getHomeOps({ isLoggedIn, userId: user.id });
  // 游客 / KYC 未过不读账户数据：模块单例里躺着 u1 的钱包与订单，
  // 读了不渲染也算越权读取（2026-12-03 的同类事故）。
  const total = kycOk ? getPlatformTotalHKD(user.id) : 0;
  const pnl = kycOk ? getPlatformOverview(user.id).pnl : 0;

  // 公告条（2026-12-15 二改）：只放平台公告（全员已发送广播），与个人通知收件箱分开。
  const announcements = platformAnnouncements();
  // 左上头像未读角标：个人通知未读口径走 data.js 单一出口（游客不读）。
  const unreadCount = isLoggedIn ? unreadNotificationsOf(user.id).length : 0;

  return (
    <div className="hb-app">
      <div className="hb-page">
        {/* 全局工具行（2026-12-15 从探索页头迁来，方案 A）：头像 → 我的、
            投资 / Web3 环境切换、在线客服 / 游客立即咨询；下方才是问候与资产。 */}
        <div className={`hb-home-tools${walletEntry ? '' : ' hb-home-tools--no-env'}`}>
          <div className="hb-disc-side">
            <button
              type="button"
              className="hb-headbtn hb-disc-me"
              onClick={() => navigate('#profile')}
              aria-label={unreadCount > 0 ? `${t('我的')} · ${unreadCount > 99 ? '99+' : unreadCount} ${t('条通知')}` : t('我的')}
            >
              <UserRound size={18} strokeWidth={1.8} aria-hidden="true" />
              {unreadCount > 0 ? (
                <span className="hb-home-me-badge" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>
              ) : null}
            </button>
          </div>
          {walletEntry ? (
            <EnvSwitch
              active="invest"
              onInvest={() => navigate('#home')}
              onWeb3={() => navigate(walletEntry.hash)}
              onWeb3Intent={walletEntry.locked ? undefined : () => { import('./wallet/WalletApp'); }}
            />
          ) : null}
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
          <h1 className="hb-home-hi">{t('您好')}</h1>
        </header>

        {kycOk ? (
          <>
            <button
              type="button"
              className="hb-pfolio hb-home-hero"
              onClick={() => navigate('#wealth-overview')}
              aria-label={`${t('平台资产（HKD）')} · ${t('资产总览')}`}
            >
              <span className="hb-home-hero-rule" aria-hidden="true" />
              <span className="hb-home-hero-top">
                <span className="hb-pfolio-k">{t('平台资产（HKD）')}</span>
                <span className="hb-home-hero-go" aria-hidden="true">
                  <ChevronRight size={14} strokeWidth={2.2} />
                </span>
              </span>
              <span className="hb-pfolio-v">{formatMoney(total)}</span>
              {Math.abs(pnl) >= 0.005 ? (
                <span className={`hb-home-pnl${pnl < 0 ? ' is-down' : ''}`}>
                  {`${t('累计收益')} ${pnl < 0 ? '-' : '+'}${formatMoney(Math.abs(pnl))}`}
                </span>
              ) : null}
              {total === 0 ? (
                <span className="hb-home-hero-sub">{t('项目与基金认购完成后，份额会显示在这里')}</span>
              ) : null}
            </button>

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
              <button type="button" className="asset-tile asset-tile--blue" onClick={() => navigate('#funds')}>
                <span className="asset-tile-ico"><TrendingUp size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('基金')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--teal" onClick={() => navigate('#projects')}>
                <span className="asset-tile-ico"><Briefcase size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('项目')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--sky" onClick={() => navigate('#events')}>
                <span className="asset-tile-ico"><CalendarDays size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('路演')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--indigo" onClick={() => navigate('#insights')}>
                <span className="asset-tile-ico"><Newspaper size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('研究')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--teal" onClick={() => navigate('#fund-operation/deposit')}>
                <span className="asset-tile-ico"><ArrowDownToLine size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('入金')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--indigo" onClick={() => navigate('#advisor')}>
                <span className="asset-tile-ico"><UserRound size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('预约会面')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--sky" onClick={() => navigate('#briefing')}>
                <span className="asset-tile-ico"><FileText size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('投后简报')}</span>
              </button>
              <button type="button" className="asset-tile asset-tile--blue" onClick={() => navigate('#documents')}>
                <span className="asset-tile-ico"><FolderOpen size={18} aria-hidden="true" /></span>
                <span className="asset-tile-t">{t('文件中心')}</span>
              </button>
            </div>

            <HomeBanner navigate={navigate} t={t} />

            <AnnouncementBar item={announcements[0]} onOpen={() => setAnnOpen(true)} t={t} />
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

            <HomeBanner navigate={navigate} t={t} />

            {isLoggedIn ? <AnnouncementBar item={announcements[0]} onOpen={() => setAnnOpen(true)} t={t} /> : null}

            <p className="hb-home-disc">
              {t('过往项目资料仅供一般参考，不构成任何投资产品的要约、招揽或投资建议。')}
            </p>
          </>
        )}
      </div>

      <HbSheet open={annOpen} title={t('平台公告')} onClose={() => setAnnOpen(false)}>
        <div className="hb-home-annlist">
          {announcements.map((a) => (
            <article key={a.id} className="hb-home-annitem">
              <h3 className="hb-home-anntitle">{t(a.title)}</h3>
              <p className="hb-home-anndate">{String(a.createdAt || '').slice(0, 10)}</p>
              <p className="hb-home-annbody">{t(a.body)}</p>
            </article>
          ))}
        </div>
      </HbSheet>
    </div>
  );
}
