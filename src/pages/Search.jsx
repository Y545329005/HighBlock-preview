import { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import {
  getLiveProjects,
  getLiveEvents,
  getLiveProjectById,
  sectors,
  contentText,
} from '../mock/data';
import { useLang } from '../i18n';
import ProjectCard from '../components/ProjectCard';
import { HbCover, HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 搜索（2026-12-01 按稿重做）：项目与路演两段结果，卡片沿用探索页骨架。
// 交互不变：输入即筛 + 行业多选（OR），回车不提交、无历史记录。

export default function SearchPage({ navigate, goBack }) {
  const { t, lang } = useLang();
  const [search, setSearch] = useState('');
  const [selectedSectors, setSelectedSectors] = useState([]);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const toggleSector = (sector) => {
    setSelectedSectors((prev) => (prev.includes(sector) ? prev.filter((s) => s !== sector) : [...prev, sector]));
  };

  const filteredProjects = getLiveProjects().filter((p) => {
    if (search) {
      const q = search.toLowerCase();
      // 项目模型 2026-12-01 重建：没有 company/location 了，检索面换成标题（中/英）+ 赛道 + 地区 + 简介
      const hay = [p.title, p.titleEn, p.sector, contentText(p.dossier?.region, lang), contentText(p.dossier?.intro, lang)]
        .filter(Boolean).join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (selectedSectors.length > 0 && !selectedSectors.includes(p.sector)) return false;
    return true;
  });

  const filteredEvents = getLiveEvents().filter((e) => {
    if (search) {
      const q = search.toLowerCase();
      const proj = e.projectId ? getLiveProjectById(e.projectId) : null;
      if (
        !e.title.toLowerCase().includes(q) &&
        !(proj?.sector && proj.sector.toLowerCase().includes(q)) &&
        !(e.projectName && e.projectName.toLowerCase().includes(q)) &&
        !(proj && [proj.title, proj.titleEn].filter(Boolean).join(' ').toLowerCase().includes(q))
      ) {
        return false;
      }
    }
    if (selectedSectors.length > 0 && !selectedSectors.includes(e.sector)) return false;
    return true;
  });

  const hasResults = filteredProjects.length > 0 || filteredEvents.length > 0;
  const hasSearch = search.trim().length > 0 || selectedSectors.length > 0;
  const searchedNotFound = hasSearch && !hasResults;

  const renderEventCard = (e, i) => {
    const proj = e.projectId ? getLiveProjectById(e.projectId) : null;
    const sector = proj ? proj.sector : e.projectName;
    const dateLine =
      lang === 'en'
        ? `${e.date.slice(5, 7)}/${e.date.slice(8, 10)}`
        : `${e.date.slice(5, 7)}${t('月')}${e.date.slice(8, 10)}${t('日')}`;
    return (
      <article key={e.id} className="hb-itemcard">
        <HbCover
          small
          accent={(i % 5) + 1}
          image={e.coverImage || undefined}
          eyebrow={t(sector)}
          name={t(e.title)}
          foot={`${dateLine} · ${e.time.split('-')[0]}`}
          onClick={() => navigate(`#event/${e.id}`)}
          ariaLabel={t(e.title)}
        />
        <div className="hb-itemcard-body">
          <p className="hb-itemcard-meta">
            {t(sector)}
            {proj ? ` · ${t(proj.sector)}` : ''}
          </p>
        </div>
      </article>
    );
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-searchbar">
            <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
              <ArrowLeft size={20} />
            </button>
            <div className="hb-searchinput" role="searchbox" aria-label={t('搜索项目或路演')}>
              <Search size={16} aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                placeholder={t('搜索项目或路演名称...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search ? (
                <button className="hb-searchclear" aria-label={t('清除搜索')} onClick={() => setSearch('')}>
                  <X size={16} />
                </button>
              ) : null}
            </div>
          </div>

          <div className="hb-filterbar" role="group" aria-label={t('行业筛选')}>
            {sectors.map((s) => (
              <button
                key={s}
                type="button"
                className={`hb-chip${selectedSectors.includes(s) ? ' is-on' : ''}`}
                aria-pressed={selectedSectors.includes(s)}
                onClick={() => toggleSector(s)}
              >
                {t(s)}
              </button>
            ))}
          </div>
        </div>

        <div className="hb-body">
          {!hasSearch ? (
            <HbEmpty title={t('输入关键词搜索项目或路演')} hint={t('选择行业筛选')} />
          ) : null}

          {searchedNotFound ? <HbEmpty title={t('未找到匹配的项目或路演')} /> : null}

          {hasSearch && hasResults ? (
            <>
              {filteredProjects.length > 0 ? (
                <>
                  <div className="hb-sectionhead">
                    <h2>{t('项目结果')} ({filteredProjects.length})</h2>
                    <button className="hb-btn hb-btn--text" onClick={() => navigate('#projects')}>
                      {t('全部')}
                    </button>
                  </div>
                  {/* 与项目市场同一个卡片：同一条档案在两个页面长得不一样，
                      读者会以为是两个东西；档口的赛道也就写了两次（2026-12-02）。 */}
                  <div className="hb-wall">
                    {filteredProjects.map((p) => (
                      <ProjectCard key={p.id} project={p} navigate={navigate} />
                    ))}
                  </div>
                </>
              ) : null}

              {filteredEvents.length > 0 ? (
                <>
                  <div className="hb-sectionhead" style={{ marginTop: 'var(--hb-s6)' }}>
                    <h2>{t('路演结果')} ({filteredEvents.length})</h2>
                    <button className="hb-btn hb-btn--text" onClick={() => navigate('#events')}>
                      {t('全部')}
                    </button>
                  </div>
                  <div className="hb-cardlist">{filteredEvents.map(renderEventCard)}</div>
                </>
              ) : null}

              <div className="hb-listend">— {t('到底了')} —</div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
