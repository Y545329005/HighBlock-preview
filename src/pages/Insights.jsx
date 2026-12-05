import { useState } from 'react';
import { getLiveProjects, sectors, contentText } from '../mock/data';
import { INSIGHTS } from '../mock/insights';
import { collectSector } from '../lib/sectorBrief';
import { sectorSlug } from '../lib/sectors';
import { useLang } from '../i18n';
import DiscoverHeader from '../components/DiscoverHeader';
import { HbChips, HbNote } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 研究（2026-12-05）
//
// 探索的第三段。内容由两类组成：
//   ① 赛道简报：由 72 份档案实时聚合（项目数 / 地区 / 阶段），零人工维护；
//   ② 观点：人工撰写的研究笔记，正文在 mock/insights.js。
//
// 为什么不做「新闻流」：没有日更的内容团队，泛市场资讯上线两周就会空。
// 简报让栏目开箱就有 12 条，观点提供深度；每条内容都必须挂到赛道或项目上，
// 否则它只是一个孤立的列表项。
export default function Insights({ navigate, goBack, setToast, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const [tab, setTab] = useState('all');

  const projects = getLiveProjects();
  const briefs = sectors.map((s) => ({ sector: s, ...collectSector(s, projects, lang) }))
    .filter((b) => b.count > 0);

  const showBriefs = tab === 'all' || tab === 'brief';
  const showNotes = tab === 'all' || tab === 'note';
  const total = briefs.length + INSIGHTS.length;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <DiscoverHeader
          navigate={navigate}
          current="insights"
          count={total}
          countLabel={t('篇研究')}
          isLoggedIn={isLoggedIn}
        />

        <div className="hb-body">
          <HbNote sub={t('研究内容仅供一般参考，不构成投资建议或任何产品的要约、招揽。')}>
            {t('投研笔记与赛道简报')}
          </HbNote>

          <div className="hb-filterbar" style={{ marginTop: 'var(--hb-s4)' }}>
            <HbChips
              ariaLabel={t('研究分类')}
              value={tab}
              onChange={setTab}
              items={[
                { key: 'all', label: t('全部') },
                { key: 'brief', label: t('赛道简报') },
                { key: 'note', label: t('观点') },
              ]}
            />
          </div>

          {showNotes ? (
            <div className="hb-ins-list">
              {INSIGHTS.map((n) => (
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
                  <span className="hb-ins-sum">{contentText(n.summary, lang)}</span>
                  <span className="hb-ins-meta">
                    <span>{n.sectors.map((s) => t(s)).join(' · ')}</span>
                    <span>{t('阅读')} ›</span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          {showBriefs ? (
            <div className="hb-ins-list" style={{ marginTop: showNotes ? 'var(--hb-s5)' : 0 }}>
              {briefs.map((b) => (
                <button
                  key={b.sector}
                  type="button"
                  className="hb-ins-card"
                  onClick={() => navigate(`#sector/${sectorSlug(b.sector)}/insights`)}
                >
                  <span className="hb-ins-top">
                    <span className="hb-ins-tag hb-ins-tag--plain">{t('赛道简报')}</span>
                    <span>{t('实时聚合')}</span>
                  </span>
                  <span className="hb-ins-title">{t(b.sector)}</span>
                  <span className="hb-ins-sum">
                    {t('{} 个项目').replace('{}', b.count)}
                    {b.topRegion ? ` · ${t('主要地区')} ${b.topRegion.name}` : ''}
                    {b.topStage ? ` · ${t('阶段')} ${b.topStage.name}` : ''}
                  </span>
                  <span className="hb-ins-meta">
                    <span>{t('数据来自项目档案')}</span>
                    <span>{t('查看赛道')} ›</span>
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('赛道简报由项目档案实时汇总；观点由投研团队撰写并经合规审阅。')}
          </p>
        </div>
      </div>
    </div>
  );
}
