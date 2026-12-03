import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { getFavoriteProjects } from '../mock/data';
import { useLang } from '../i18n';
import ProjectCard from '../components/ProjectCard';
import { HbButton, HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 我的 · 关注项目（2026-12-02）
//
// 关注必须有落点：卡片上的星标如果点了没处看，就是一条死链。这一页回答
// 「我关注了哪些」——列表页与这里共用同一个 ProjectCard，名字、赛道、星标状态
// 才不会两处漂移。
//
// 口径：关注只用于回看，不等于咨询，也不产生任何资格或报价。星标在详情页不重复
// 出现（详情页的第五段只有「咨询」这一个动作），避免同一条关系出现两种入口。
export default function Favorites({ navigate, goBack, setToast }) {
  const { t } = useLang();
  // 取消关注后本页要立刻少一张卡：数据变了但页面不会自己重渲染，用一个计数触发
  const [, setTick] = useState(0);
  const list = getFavoriteProjects();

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
                {t('关注项目')}
              </h1>
            </div>
            {list.length > 0 ? <span className="hb-small hb-detailbar-end">{t('{} 个').replace('{}', list.length)}</span> : null}
          </div>
        </div>

        <div className="hb-body">
          {list.length === 0 ? (
            <HbEmpty title={t('还没有关注的项目')} hint={t('在项目卡片上点星标，就能在这里找到它')}>
              <div style={{ marginTop: 'var(--hb-s5)' }}>
                <HbButton variant="outline" onClick={() => navigate('#projects')}>
                  {t('去项目市场')}
                </HbButton>
              </div>
            </HbEmpty>
          ) : (
            <>
              <p className="hb-meta-line">{t('关注只用于回看，不代表认购或咨询意向。')}</p>
              <div className="hb-wall">
                {list.map((p) => (
                  <ProjectCard
                    key={p.id}
                    project={p}
                    navigate={navigate}
                    setToast={setToast}
                    onToggle={() => setTick((n) => n + 1)}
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
