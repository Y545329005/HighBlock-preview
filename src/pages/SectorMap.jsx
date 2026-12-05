import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { getLiveProjects, contentText, projectTitle } from '../mock/data';
import { useLang } from '../i18n';
import { sectorSlug } from '../lib/sectors';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 赛道地图（2026-12-05）
//
// 72 份档案是平台唯一不可替代的资产，但列表只回答「有哪些」，不回答「集中在哪」。
// 这一页把已有字段（sector / region / deal.stage）聚合面积图：色块面积 = 项目数量。
// 零新增内容，全部由 seed 派生——运营不需要为它持续供稿。
//
// 点色块不跳详情，而是进「该赛道的档案列表」：地图回答分布，列表回答项目。
// 筛选条件用 sessionStorage 式的一次性键交接（项目页没有 query 路由），读一次即清。
export default function SectorMap({ navigate, goBack }) {
  const { t, lang } = useLang();
  const [sel, setSel] = useState(null);

  const groups = useMemo(() => {
    const map = new Map();
    getLiveProjects().forEach((p) => {
      const g = map.get(p.sector) || { sector: p.sector, items: [], regions: {}, stages: {} };
      g.items.push(p);
      const region = contentText(p.dossier?.region, lang) || '—';
      const stage = contentText(p.dossier?.deal?.stage, lang) || '—';
      g.regions[region] = (g.regions[region] || 0) + 1;
      g.stages[stage] = (g.stages[stage] || 0) + 1;
      map.set(p.sector, g);
    });
    return [...map.values()].sort((a, b) => b.items.length - a.items.length);
  }, [lang]);

  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const current = groups.find((g) => g.sector === sel) || groups[0] || null;

  const rows = [];
  for (let i = 0; i < groups.length; i += 3) rows.push(groups.slice(i, i + 3));
  const rowMax = Math.max(1, ...rows.map((r) => r.reduce((n, g) => n + g.items.length, 0)));

  const regionText = current
    ? Object.entries(current.regions)
        .filter(([k]) => k && k !== '—')
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([k, n]) => `${k} ${n}`).join(' · ')
    : '';

  const openSector = () => {
    if (!current) return;
    navigate(`#sector/${sectorSlug(current.sector)}`);
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('赛道地图')}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{t('{} 个赛道').replace('{}', groups.length)}</span>
          </div>
        </div>

        <div className="hb-body">
          <p className="hb-note">
            {t('赛道按档案现有分类聚合，不代表任何收益或排名。')}
          </p>

          <p className="hb-meta-line">
            {t('共 {} 份档案，色块面积代表项目数量').replace('{}', total)}
          </p>

          {rows.length === 0 ? (
            <p className="hb-meta-line">{t('暂无项目档案')}</p>
          ) : (
            <div className="hb-smap" role="group" aria-label={t('赛道地图')}>
              {rows.map((row, ri) => (
                <div className="hb-smap-row" key={ri}>
                  {row.map((g) => {
                    const on = current && g.sector === current.sector;
                    return (
                      <button
                        key={g.sector}
                        type="button"
                        className={`hb-smap-cell${on ? ' is-on' : ''}`}
                        style={{ flexGrow: g.items.length, flexBasis: 0 }}
                        aria-pressed={Boolean(on)}
                        onClick={() => setSel(g.sector)}
                      >
                        <span className="hb-smap-name">{t(g.sector)}</span>
                        <b className="hb-smap-n">{g.items.length}</b>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}

          <div className="hb-smap-legend">
            <b />{t('项目数量越多，色块越大')}
            <b className="g" />{t('当前选中')}
          </div>

          {current ? (
            <button
              type="button"
              className="hb-smap-panel"
              onClick={openSector}
              aria-label={`${t('查看赛道')} ${t(current.sector)}`}
            >
              <div className="hb-smap-panel-top">
                <b>{t(current.sector)}</b>
                <span>{t('{} 个项目').replace('{}', current.items.length)}{regionText ? ` · ${regionText}` : ''}</span>
              </div>
              <div className="hb-smap-projects">
                {current.items.slice(0, 4).map((p) => (
                  <span key={p.id}>{projectTitle(p, lang)}</span>
                ))}
                {current.items.length > 4 ? <span>+{current.items.length - 4}</span> : null}
              </div>
              <ChevronRight size={16} className="hb-smap-panel-go" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
