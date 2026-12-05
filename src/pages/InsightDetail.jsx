import { ArrowLeft } from 'lucide-react';
import { getLiveProjectById, projectTitle, contentText } from '../mock/data';
import { getInsight } from '../mock/insights';
import { sectorSlug } from '../lib/sectors';
import { useLang } from '../i18n';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 观点详情（2026-12-05）
//
// 只做三件事：讲清楚一个判断、给出依据、回到相关的赛道与项目。
// 不写目标价、不评排名、不出现「建议买入」；正文由投研撰写，页脚统一合规声明。
export default function InsightDetail({ id, navigate, goBack }) {
  const { t, lang } = useLang();
  const note = getInsight(id);

  if (!note) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#insights')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('观点')}
              </h1>
            </div>
          </div>
          <p className="hb-meta-line">{t('没有找到这篇内容。')}</p>
          <HbButton variant="outline" onClick={() => navigate('#insights')}>{t('返回研究')}</HbButton>
        </div>
      </div>
    );
  }

  const projects = (note.projects || [])
    .map((pid) => getLiveProjectById(pid))
    .filter(Boolean);

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#insights')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('观点')}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{note.date}</span>
          </div>
        </div>

        <div className="hb-body">
          <article>
            <p className="hb-eyebrow hb-eyebrow--gold">
              {note.sectors.map((s) => t(s)).join(' · ')}
            </p>
            <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', lineHeight: 1.3 }}>
              {contentText(note.title, lang)}
            </h1>
            <p className="hb-ins-lede">{contentText(note.summary, lang)}</p>

            {note.body.map((sec, i) => (
              <section key={i}>
                <h2 className="hb-ins-h">{contentText(sec.h, lang)}</h2>
                <p className="hb-ins-p">{contentText(sec.p, lang)}</p>
              </section>
            ))}

            <div className="hb-ins-src">
              <b>{t('资料来源')}</b>
              {note.sources.map((s, i) => (
                <span key={i}>{contentText(s, lang)}</span>
              ))}
              <p>{t('本文只陈述公开资料与判断依据，不构成投资建议，也不代表任何产品的要约或招揽。')}</p>
            </div>
          </article>

          {note.sectors?.length ? (
            <div className="hb-sec">
              <div className="hb-sec-h">{t('相关赛道')}</div>
              <div className="hb-smap-projects">
                {note.sectors.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="hb-docs-chip"
                    onClick={() => navigate(`#sector/${sectorSlug(s)}`)}
                  >
                    {t(s)} ›
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {projects.length ? (
            <div className="hb-sec">
              <div className="hb-sec-h">{t('相关项目')}</div>
              <div className="hb-smap-projects">
                {projects.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="hb-docs-chip"
                    onClick={() => navigate(`#project/${p.id}`)}
                  >
                    {projectTitle(p, lang)} ›
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
