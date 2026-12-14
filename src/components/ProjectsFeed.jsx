// 项目档案段（72 条）
//
// 口径（2026-10-26 合规复查沿用）：只陈列以往介绍过的项目，不构成业绩表述或招揽。
//
// 2026-12-10 第二轮：从整页拆成「段」——探索把路演与项目合成一条滚动（DiscoverFeed），
// 页头与页签由外层统一渲染。这里只负责搜索条 / 赛道筛选 / 卡片墙本身。
// 搜索条必须留在段容器里（吸顶规则是 `.hb-feed-seg > .hb-searchwrap`），
// 这样它的吸顶范围止于项目段尾，不会跟到研究与基金段。
//
// 结构（2026-12-05 用户标注后定版）：
// 1. 去掉「精选项目 / 更多项目」两段与段头，72 条一次平铺；前两张仍跨两列。
// 2. 14 枚赛道筹码收成「全部 / 已关注 / 赛道」三枚，赛道开底部面板（12 个赛道 + 数量）。
// 3. 搜索与赛道筛选仍可叠加；筛选/搜索后全部等宽（不再有「精选」的宽卡）。

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import {
  getLiveProjects,
  getFavoriteProjects,
  getPiStatusForUser,
  PI_STATUS,
  currentUser,
  contentText,
  sectors,
} from '../mock/data';
import { useLang } from '../i18n';
import { takeSectorFilter } from '../lib/sectorFilter';
import ProjectCard from '../components/ProjectCard';
import { orderProjectList } from '../lib/projectOrder';
import { HbEmpty, HbSheet } from '../ui/components';

export default function ProjectsFeed({ navigate, setToast, isLoggedIn = true, onContentChange }) {
  const { t, lang } = useLang();
  // 赛道入口交接（2026-12-05）：从赛道详情「查看全部项目」过来时带着赛道值，读一次即清；
  // 值不在 sectors 里（旧值 / 手改）就落回全部，不让列表空着。
  const [sector, setSector] = useState(() => {
    const v = takeSectorFilter();
    return v && sectors.includes(v) ? v : 'all';
  });
  // 页内搜索（2026-12-02 反馈）：72 条已经要滚 8 屏，档案只会更多。
  // 搜索框与筛选行一起吸顶，滚到任何位置都能直接筛。
  const [q, setQ] = useState('');
  const [sheetOpen, setSheetOpen] = useState(false);
  const query = q.trim().toLowerCase();
  // 关注变化要让「已关注」档当场重算（取消后那张卡必须立刻消失）。
  const [, setFavTick] = useState(0);

  // 筛选 / 搜索会改变本段高度。探索是四段一条滚动，段一变矮浏览器就会把滚动夹到新底部、
  // 把人甩进后面的段——所以一变就回段顶。
  // 用「值有没有真的变」判断，不用 first-run 标记：严格模式会把挂载 effect 跑两遍，
  // 标记在第二遍已经失效，会把刚打开的页面按到项目段顶。
  const lastFilter = useRef({ q, sector });
  useEffect(() => {
    const prev = lastFilter.current;
    if (prev.q === q && prev.sector === sector) return;
    lastFilter.current = { q, sector };
    if (onContentChange) onContentChange();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, sector]);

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

  // 前两张跨两列只发生在默认视图；切到赛道 / 已关注或搜索结果后全部等宽——
  // 筛选结果里冒两张宽卡会被读成「这两条是精选」。
  const browseAll = sector === 'all' && !query;
  // 2026-12-06 内容分级：非 PI 不按「可认购优先」排序——那本身就是可行动性暗示。
  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  // 顺序口径抽到 lib/projectOrder：项目档案与路演段尾共用同一份（2026-12-10）。
  const list = browseAll ? orderProjectList(base, piOk) : base;
  const wideFirst = browseAll ? 2 : 0;

  // 面板里的数量：始终按全部档案算，不受当前搜索/关注影响。
  const sectorCounts = {};
  all.forEach((p) => {
    sectorCounts[p.sector] = (sectorCounts[p.sector] || 0) + 1;
  });
  // 抽屉是唯一的赛道面：按数量降序排，「哪里项目多」由顺序 + 数字表达。
  const sortedSectors = [...sectors].sort((a, b) => (sectorCounts[b] || 0) - (sectorCounts[a] || 0));

  const sectorActive = sector !== 'all' && sector !== 'saved';
  // 触发键只写当前值：默认「赛道」，选中后直接写赛道名。
  const sectorLabel = sectorActive ? t(sector) : t('赛道');

  const pickSector = (key) => {
    setSector(key);
    setSheetOpen(false);
  };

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
    <>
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

        <div className="hb-filterbar" role="group" aria-label={t('项目赛道')}>
          <button
            type="button"
            aria-pressed={sector === 'all'}
            className={`hb-chip${sector === 'all' ? ' is-on' : ''}`}
            onClick={() => setSector('all')}
          >
            {t('全部')}
          </button>
          <button
            type="button"
            aria-pressed={sector === 'saved'}
            className={`hb-chip${sector === 'saved' ? ' is-on' : ''}`}
            onClick={() => setSector('saved')}
          >
            {t('已关注')}
          </button>
          <button
            type="button"
            className={`hb-sectortrigger${sectorActive ? ' is-on' : ''}`}
            aria-label={sectorActive ? `${t('赛道')}：${t(sector)}` : t('赛道')}
            aria-haspopup="dialog"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen(true)}
          >
            <span>{sectorLabel}</span>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="hb-subblock">
        {list.length === 0 ? (
          query ? (
            <HbEmpty title={t('没有找到相关项目')} hint={t('换个关键词，或清空赛道筛选再试')} />
          ) : sector === 'saved' ? (
            <HbEmpty title={t('还没有关注的项目')} hint={t('在项目卡片上点星标，就能在这里找到它')} />
          ) : (
            <HbEmpty title={t('暂无相关项目')} />
          )
        ) : (
          <>
            {/* 「到底了」只在整条探索的末尾出现：项目后面还有研究与基金，这里说结束是假话 */}
            <div className="hb-wall">{list.map((p, i) => renderCard(p, i < wideFirst))}</div>
          </>
        )}
      </div>

      <HbSheet open={sheetOpen} title={t('选择赛道')} onClose={() => setSheetOpen(false)}>
        <div className="hb-sectorgrid" role="group" aria-label={t('选择赛道')}>
          <button
            type="button"
            className={sector === 'all' ? 'is-on' : ''}
            aria-pressed={sector === 'all'}
            onClick={() => pickSector('all')}
          >
            {t('全部赛道')}
            <i>{all.length}</i>
          </button>
          {sortedSectors.map((s) => (
            <button
              key={s}
              type="button"
              className={sector === s ? 'is-on' : ''}
              aria-pressed={sector === s}
              onClick={() => pickSector(s)}
            >
              {t(s)}
              <i>{sectorCounts[s] || 0}</i>
            </button>
          ))}
        </div>
      </HbSheet>
    </>
  );
}
