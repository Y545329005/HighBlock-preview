import { useState } from 'react';
import { ArrowLeft, ChevronRight, Search, X } from 'lucide-react';
import {
  getLiveProjects,
  getFavoriteProjects,
  projectStatusOf,
  contentText,
  sectors,
} from '../mock/data';
import { useLang } from '../i18n';
import { takeSectorFilter } from '../lib/sectorFilter';
import DiscoverHeader from '../components/DiscoverHeader';
import ProjectCard from '../components/ProjectCard';
import { HbChips, HbEmpty, HbSectionHead } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 项目市场（2026-12-01 · 72 条项目档案；2026-12-02 逐屏反馈后三稿）
//
// 为什么不再有「进行中 / 已结束」两签：附件里 72 条路演状态全是「已结束」。
// 两签会空掉一签，而项目本身是档案不是待售标的——按赛道找比按状态分栏有用得多。
// 所以：精选（附件的 featured）+ 其余 + 赛道筹码，两列网格（一屏 6 条）。
//
// 三稿的结构：
// 1. 精选头两张跨两列，且**精选条数保持双数**——单数会在两列网格里空出一格；
// 2. 筹码第二档是「已关注」——有星标就必须有地方按星标筛；
// 3. 免责声明只限定本页项目，不替全平台做「不透过线上销售」的全称否定。
//
// 口径沿用 2026-10-26 合规复查：只陈列以往介绍过的项目，不构成业绩表述或招揽。

export default function ProjectMarket({ navigate, embed = false, goBack, setToast, isLoggedIn = true }) {
  const { t, lang } = useLang();
  // 赛道入口交接（2026-12-05）：从赛道地图过来时带着赛道值，读一次即清；
  // 值不在 sectors 里（旧值 / 手改）就落回全部，不让列表空着。
  const [sector, setSector] = useState(() => {
    const v = takeSectorFilter();
    return v && sectors.includes(v) ? v : 'all';
  });
  // 页内搜索（2026-12-02 反馈）：72 条已经要滚 8 屏，档案只会更多。
  // 搜索框与筹码一起吸顶，滚到任何位置都能直接筛。
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  // 关注变化要让「已关注」档当场重算（取消后那张卡必须立刻消失）。
  // 卡片自己的星标状态在组件内，页面不重渲染的话它会留在网格里直到下次跳转（2026-12-02 实测）。
  const [, setFavTick] = useState(0);

  const all = [...getLiveProjects()].sort((a, b) => (a.rank || 0) - (b.rank || 0));

  // 检索面与搜索页一致：标题（中/繁/英）+ 赛道（键与译文）+ 简介。
  // 72 条全量过滤，不需要防抖——一次匹配不到 1ms。
  const hit = (p) => {
    if (!query) return true;
    const hay = [
      p.title,
      p.titleEn,
      p.sector,
      t(p.sector),
      contentText(p.dossier?.intro, lang),
      contentText(p.dossier?.note, lang),
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(query);
  };

  // 游客态（2026-12-02）：收藏与浏览记录都属于用户，未登录时按空集合处理。
  const base = (sector === 'saved' ? (isLoggedIn ? getFavoriteProjects() : [])
    : sector === 'all' ? all
      : all.filter((p) => p.sector === sector)).filter(hit);

  // 只有「全部」且没在搜索时分精选 / 更多：搜索结果是一份平铺清单
  const grouped = sector === 'all' && !query;
  const featured = grouped ? base.filter((p) => p.featured) : [];
  const rest = grouped ? base.filter((p) => !p.featured) : [...base];

  // 精选补到双数：数据里 featured 是 5 条，从「更多」借第一条补齐（附件也是取前 6：2 大 + 4 小）
  if (featured.length % 2 === 1 && rest.length > 0) featured.push(rest.shift());

  // 精选顺序按「可行动性」：可认购 → 额度已满 → 其余档案（2026-12-05）。
  // 头两张是大卡，让它先回答「现在能不能投」；同状态保持 rank 顺序（Array.sort 稳定）。
  // 只在渲染层排序，不改 featured 字段——避免触发发布指纹。
  const statusOrder = { open: 0, wait: 1, ended: 2 };
  featured.sort((a, b) => statusOrder[projectStatusOf(a.id)] - statusOrder[projectStatusOf(b.id)]);

  const restTitle = query
    ? t('搜索结果')
    : sector === 'all' ? t('更多项目')
      : sector === 'saved' ? t('已关注')
        : t(sector);

  const renderCard = (p, wide = false) => (
    <ProjectCard
      key={p.id}
      project={p}
      wide={wide}
      navigate={navigate}
      setToast={setToast}
      onToggle={() => setFavTick((n) => n + 1)}
      isLoggedIn={isLoggedIn}
    />
  );

  return (
    <div className="hb-app">
      <div className="hb-page">
        <DiscoverHeader
          navigate={navigate}
          current="projects"
          count={all.length}
          right={
            embed ? (
              <button className="hb-btn hb-btn--text" onClick={() => goBack('#wealth')} aria-label={t('返回')}>
                <ArrowLeft size={18} />
              </button>
            ) : undefined
          }
          isLoggedIn={isLoggedIn}
          showMe={!embed}
        />

        <div className="hb-body">
          <button type="button" className="hb-entry" onClick={() => navigate('#sector-map')}>
            <span className="hb-entry-main">
              <b>{t('赛道地图')}</b>
              <small>{t('{} 份档案按赛道聚合，先看分布再挑项目').replace('{}', all.length)}</small>
            </span>
            <ChevronRight size={16} className="hb-entry-go" aria-hidden="true" />
          </button>

          <div className="hb-searchwrap">
            <div className="hb-quicksearch">
              <Search size={15} aria-hidden="true" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('搜索项目、赛道或关键词')}
                aria-label={t('搜索项目')}
                enterKeyHint="search"
                autoComplete="off"
                spellCheck={false}
              />
              {q ? (
                <button
                  type="button"
                  className="hb-quicksearch-clear"
                  onClick={() => setQ('')}
                  aria-label={t('清除搜索')}
                >
                  <X size={13} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <HbChips
              ariaLabel={t('项目赛道')}
              value={sector}
              onChange={setSector}
              items={[
                { key: 'all', label: t('全部') },
                { key: 'saved', label: t('已关注') },
                ...sectors.map((s) => ({ key: s, label: t(s) })),
              ]}
            />
          </div>

          <div className="hb-subblock">
            {base.length === 0 ? (
              query ? (
                <HbEmpty title={t('没有找到相关项目')} hint={t('换个关键词，或清空赛道筛选再试')} />
              ) : sector === 'saved' ? (
                <HbEmpty title={t('还没有关注的项目')} hint={t('在项目卡片上点星标，就能在这里找到它')} />
              ) : (
                <HbEmpty title={t('暂无相关项目')} />
              )
            ) : (
              <>
                {featured.length > 0 ? (
                  <>
                    <HbSectionHead title={t('精选项目')} meta={t('{} 个').replace('{}', featured.length)} />
                    <div className="hb-wall">{featured.map((p, i) => renderCard(p, i < 2))}</div>
                  </>
                ) : null}

                {rest.length > 0 ? (
                  <>
                    <HbSectionHead title={restTitle} meta={t('{} 个').replace('{}', rest.length)} />
                    <div className="hb-wall">{rest.map((p) => renderCard(p))}</div>
                  </>
                ) : null}

                <div className="hb-listend">— {t('到底了')} —</div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
