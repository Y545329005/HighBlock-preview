// 项目档案列表（72 条）
//
// 口径（2026-10-26 合规复查沿用）：只陈列以往介绍过的项目，不构成业绩表述或招揽。
//
// 结构（2026-12-05 用户标注后定版）：
// 1. 去掉「精选项目 / 更多项目」两段与段头，72 条一次平铺；前两张仍跨两列。
//    featured 字段仍在数据与发布快照里，只改渲染层——不升 STATE_VERSION、不重算指纹。
// 2. 14 枚赛道筹码收成「全部 / 已关注 / 赛道」三枚，赛道开底部面板（12 个赛道 + 数量）；
//    赛道地图已于同日下线（抽屉是唯一的赛道面），从赛道详情「查看全部」回来的交接不变。
// 3. 搜索与赛道筛选仍可叠加；筛选/搜索后全部等宽（不再有「精选」的宽卡）。

import { useState } from 'react';
import { ArrowLeft, ChevronDown, Search, X } from 'lucide-react';
import {
  getLiveProjects,
  getFavoriteProjects,
  projectStatusOf,
  getPiStatusForUser,
  PI_STATUS,
  currentUser,
  contentText,
  sectors,
} from '../mock/data';
import { useLang } from '../i18n';
import { takeSectorFilter } from '../lib/sectorFilter';
import DiscoverHeader from '../components/DiscoverHeader';
import ProjectCard from '../components/ProjectCard';
import { HbEmpty, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

export default function ProjectMarket({ navigate, embed = false, goBack, setToast, isLoggedIn = true }) {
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

  // 平铺后的顺序保持原样：精选在前（内部按可行动性排序），其余按 rank。
  // 前两张跨两列只发生在默认视图；切到赛道 / 已关注或搜索结果后全部等宽——
  // 筛选结果里冒两张宽卡会被读成「这两条是精选」。
  const browseAll = sector === 'all' && !query;
  // 2026-12-06 内容分级：非 PI 不按「可认购优先」排序——那本身就是可行动性暗示。
  // 公开层回到 rank / 编辑顺序；只有已确认 PI 才把可认购的排到前面。
  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  const statusOrder = { open: 0, wait: 1, ended: 2 };
  const featured = base.filter((p) => p.featured);
  const list = browseAll
    ? [
      ...(piOk
        ? featured.sort((a, b) => statusOrder[projectStatusOf(a.id)] - statusOrder[projectStatusOf(b.id)])
        : featured),
      ...base.filter((p) => !p.featured),
    ]
    : base;
  const wideFirst = browseAll ? 2 : 0;

  // 面板里的数量：始终按全部档案算，不受当前搜索/关注影响。
  // 口径是「这个赛道有多少份档案」，不是「当前筛剩多少」。
  const sectorCounts = {};
  all.forEach((p) => {
    sectorCounts[p.sector] = (sectorCounts[p.sector] || 0) + 1;
  });
  // 地图页下线（2026-12-06）后，抽屉是唯一的赛道面：按数量降序排，
  // 「哪里项目多」由顺序 + 数字表达，不再为面积编码多开一页。
  const sortedSectors = [...sectors].sort((a, b) => (sectorCounts[b] || 0) - (sectorCounts[a] || 0));

  const sectorActive = sector !== 'all' && sector !== 'saved';
  // 触发键只写当前值：默认「赛道」，选中后直接写赛道名。
  // 不写「赛道 · 交易与金融」——320 下这串会让整行溢出（2026-12-06 实测）。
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
                <div className="hb-wall">{list.map((p, i) => renderCard(p, i < wideFirst))}</div>
                <div className="hb-listend">— {t('到底了')} —</div>
              </>
            )}
          </div>
        </div>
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
    </div>
  );
}
