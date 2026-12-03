import { ArrowLeft } from 'lucide-react';
import { getViewedProjects } from '../mock/data';
import { useLang } from '../i18n';
import ProjectCard from '../components/ProjectCard';
import { HbButton, HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 我的 · 浏览记录（2026-12-02）
//
// 这是「我的」金刚区第一格数字的落点。浏览是被动痕迹，与关注（主动收藏）、
// 对比（研究工具）、咨询（有状态机的单据）都不是一回事：这里只回答「我最近看过哪些档案」。
//
// 复用 ProjectCard 而不是另写行式：同一条档案在列表页、关注页、这里长得一样，
// 读者才不会以为是三个不同的东西。卡片上的星标仍可直接取消/添加关注。
//
// 记录口径在数据层：同一条档案只留最近一次，每人上限 50 条（recordProjectView）。
export default function ViewHistory({ navigate, goBack, setToast }) {
  const { t } = useLang();
  const list = getViewedProjects();

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#profile')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('浏览记录')}
              </h1>
            </div>
            {list.length > 0 ? <span className="hb-small hb-detailbar-end">{t('{} 条').replace('{}', list.length)}</span> : null}
          </div>
        </div>

        <div className="hb-body">
          {list.length === 0 ? (
            <HbEmpty title={t('还没有浏览记录')} hint={t('打开过的项目档案会出现在这里')}>
              <div style={{ marginTop: 'var(--hb-s5)' }}>
                <HbButton variant="outline" onClick={() => navigate('#projects')}>
                  {t('去项目市场')}
                </HbButton>
              </div>
            </HbEmpty>
          ) : (
            <>
              <p className="hb-meta-line">{t('只在本机保存，用于回看，不会作为咨询线索。')}</p>
              <div className="hb-wall">
                {list.map(({ project }) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    navigate={navigate}
                    setToast={setToast}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
