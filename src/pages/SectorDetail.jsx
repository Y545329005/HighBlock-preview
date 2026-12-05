import { ArrowLeft } from 'lucide-react';
import { getLiveProjects, contentText } from '../mock/data';
import { INSIGHTS } from '../mock/insights';
import { collectSector } from '../lib/sectorBrief';
import { sectorBySlug } from '../lib/sectors';
import { setSectorFilter } from '../lib/sectorFilter';
import { useLang } from '../i18n';
import ProjectCard from '../components/ProjectCard';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 赛道详情（2026-12-05）
//
// 从赛道地图或研究简报进来。它不是「筛过的项目列表」——那在地图面板已经有；
// 它回答的是「这个赛道在平台里长什么样」：多少项目、分布在哪些地区、什么阶段、
// 有哪些相关观点。全部由档案聚合，不手写 12 段赛道文案。
export default function SectorDetail({ id, from, navigate, goBack, setToast, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const sector = sectorBySlug(id);
  const backTo = from === 'insights' ? '#insights' : '#sector-map';

  if (!sector) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack(backTo)}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('赛道')}
              </h1>
            </div>
          </div>
          <p className="hb-meta-line">{t('没有找到这个赛道。')}</p>
          <HbButton variant="outline" onClick={() => navigate('#sector-map')}>{t('返回赛道地图')}</HbButton>
        </div>
      </div>
    );
  }

  const stats = collectSector(sector, getLiveProjects(), lang);
  const notes = INSIGHTS.filter((n) => (n.sectors || []).includes(sector));

  const openAll = () => {
    setSectorFilter(sector);
    navigate('#projects');
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack(backTo)}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t(sector)}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{stats.count} {t('个项目')}</span>
          </div>
        </div>

        <div className="hb-body">
          <p className="hb-eyebrow hb-eyebrow--gold">{t('赛道档案')}</p>
          <p className="hb-meta-line">
            {t('收录 {} 个项目，覆盖 {} 个地区').replace('{}', stats.count).replace('{}', stats.regions.length)}
            {stats.topStage ? ` · ${t('阶段以 {} 为主').replace('{}', stats.topStage.name)}` : ''}
          </p>

          <div className="hb-sec-stats">
            <div className="hb-sec-stat"><b>{stats.count}</b><span>{t('项目')}</span></div>
            <div className="hb-sec-stat"><b>{stats.regions.length}</b><span>{t('地区')}</span></div>
            <div className="hb-sec-stat">
              <b>{stats.topStage ? stats.topStage.name : '—'}</b><span>{t('主要阶段')}</span>
            </div>
            <div className="hb-sec-stat">
              <b>{stats.topType ? stats.topType.name : '—'}</b><span>{t('交易类型')}</span>
            </div>
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">{t('项目分布')}</div>
            {stats.regions.slice(0, 4).map((r) => (
              <div className="hb-kv" key={r.name}>
                <span>{r.name}</span>
                <b>{r.count}</b>
              </div>
            ))}
          </div>

          {notes.length ? (
            <div className="hb-sec">
              <div className="hb-sec-h">{t('相关观点')}</div>
              {notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  className="hb-ins-card"
                  onClick={() => navigate(`#insight/${n.id}`)}
                >
                  <span className="hb-ins-top">
                    <span className="hb-ins-tag">{t('观点')}</span>
                    <span>{n.date}</span>
                  </span>
                  <span className="hb-ins-title">{contentText(n.title, lang)}</span>
                  <span className="hb-ins-meta">
                    <span>{t('阅读')} ›</span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="hb-sec">
            <div className="hb-sec-h">{t('全部项目')}<small>{stats.count}</small></div>
            <div className="hb-wall">
              {stats.items.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  navigate={navigate}
                  setToast={setToast}
                  isLoggedIn={isLoggedIn}
                />
              ))}
            </div>
            <div style={{ marginTop: 'var(--hb-s5)' }}>
              <HbButton variant="outline" block onClick={openAll}>
                {t('在项目列表中查看')}
              </HbButton>
            </div>
          </div>

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('赛道归类与数据均来自项目档案，不代表收益、排名或任何投资建议。')}
          </p>
        </div>
      </div>
    </div>
  );
}
