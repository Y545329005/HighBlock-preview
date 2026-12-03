import { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import {
  getCompareProjects, toggleCompare, projectTitle, contentText,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 我的 · 项目对比（2026-12-02）
//
// 对比从「详情页弹层」搬到独立页：对比的对象是**多个项目**，与当前这一条无关。
// 放在详情页弹层里，读者会以为是在对比当前项目；而且弹层一关，选中的东西就没有落点。
//
// 表格只有三行（项目 / 赛道 / 路演），与附件一致——列头写项目名、第一行再写一遍是重复。
// 手机上没有「并排三列」的宽度，所以第一列（行标题）吸在左边，其余列横向滚动。
export default function CompareProjects({ navigate, goBack }) {
  const { t, lang } = useLang();
  // 移除/清空改的是模块数组，React 不会因此重渲染，用一个计数触发
  const [, setTick] = useState(0);
  const items = getCompareProjects();
  const L = (v) => contentText(v, lang);

  const remove = (pid) => {
    toggleCompare(pid);
    setTick((n) => n + 1);
  };

  const clear = () => {
    items.forEach((p) => toggleCompare(p.id));
    setTick((n) => n + 1);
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
                {t('项目对比')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          {items.length === 0 ? (
            <HbEmpty
              title={t('还没有加入对比的项目')}
              hint={t('在项目档案页点「对比」，就能在这里并列比较')}
            >
              <div style={{ marginTop: 'var(--hb-s5)' }}>
                <HbButton variant="outline" onClick={() => navigate('#projects')}>
                  {t('去项目市场')}
                </HbButton>
              </div>
            </HbEmpty>
          ) : (
            <>
              {/* 提示与「清空」同一行：清空是破坏性动作，挨着解释放比顶栏更合适，
                  也不会把大标题挤成一行两个字 */}
              <div className="hb-cmp-meta">
                <span className="hb-meta-line">
                  {items.length === 1
                    ? t('再加入一个项目就能对比')
                    : t('左右滑动查看全部项目，最多 3 个')}
                </span>
                <button type="button" className="hb-cmp-clear" onClick={clear}>
                  {t('清空选择')}
                </button>
              </div>

              <div className="hb-cmpwrap">
                <table className="hb-cmp">
                  <tbody>
                    <tr>
                      <th scope="row">{t('项目')}</th>
                      {items.map((p) => (
                        <td key={p.id}>
                          <div className="hb-cmp-col">
                            <button
                              type="button"
                              className="hb-cmp-name"
                              onClick={() => navigate(`#project/${p.id}`)}
                            >
                              {projectTitle(p, lang)}
                            </button>
                            {/* × 贴在名字右端：三列并排时，三个「移除」文字链接会连成一条噪音 */}
                            <button
                              type="button"
                              className="hb-cmp-remove"
                              aria-label={`${t('移除')} ${projectTitle(p, lang)}`}
                              onClick={() => remove(p.id)}
                            >
                              <X size={14} strokeWidth={2} aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <th scope="row">{t('赛道')}</th>
                      {items.map((p) => <td key={p.id}>{t(p.sector)}</td>)}
                    </tr>
                    <tr>
                      <th scope="row">{t('路演')}</th>
                      {items.map((p) => (
                        <td key={p.id}>{L(p.dossier?.roadshowStatus) || t('已结束')}</td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>

              <HbButton block variant="outline" onClick={() => navigate('#projects')}>
                {t('继续挑选项目')}
              </HbButton>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
