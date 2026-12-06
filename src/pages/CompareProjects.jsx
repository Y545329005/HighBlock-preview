import { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import {
  getCompareProjects, toggleCompare, projectTitle,
  getProjectOffering, projectStatusOf, riskRankOf, formatMoney,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbEmpty, HbPill } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 我的 · 项目对比（2026-12-02，2026-12-06 按参考稿补维度）
//
// 对比从「详情页弹层」搬到独立页：对比的对象是**多个项目**，与当前这一条无关。
// 放在详情页弹层里，读者会以为是在对比当前项目；而且弹层一关，选中的东西就没有落点。
//
// 行按「档案事实 + 认购条款」两层：状态 / 赛道 对 72 条全量成立；
// 起投门槛 / 持有结构 / 风险等级 / 前端费用 / 退出费用 来自 projectOfferings
// （目前只有 p2 / p9 / p10 / p4 有）。无认购的档案不排四行「—」：
// 只在起投门槛那格说明一次「暂无可供份额」，其余三格写「—」。
//
// 参考稿里的「估值 / 净值」与「锁定期」不上：前者只有 7/72 条有历史融资轮披露估值
// （不是当期估值），后者根本没有字段（详情页只写「以认购协议为准」）。
// 也不做「操作」行——列头的项目名本身就是详情页入口，再来一个「看详情」是同一个动作。
//
// 手机上没有「并排三列」的宽度，所以第一列（行标题）吸在左边，其余列横向滚动。

// 状态与列表卡同一套语义：可认购（金）/ 额度已满（橙）/ 已结束（灰）。
// 表内是白底，用 HbPill 的浅底档，不搬封面上的实心胶囊。
const STATUS = {
  open: { label: '可认购', tone: 'gold' },
  wait: { label: '额度已满', tone: 'warn' },
  ended: { label: '已结束', tone: 'plain' },
};

const ccySymbol = (ccy) => (ccy === 'USD' ? '$' : ccy === 'CNY' ? '¥' : 'HK$');

// 金额走 formatMoney（概览口径：整数不带 .00），与单据的 formatExactAmount 区分。
const minText = (o) => (
  o && o.minAmount != null ? `${ccySymbol(o.currency)}${formatMoney(o.minAmount)}` : null
);

// cell 返回 null 表示「该项目没有这一项」，由 empty 决定空白怎么写。
const ROWS = [
  {
    label: '状态',
    cell: (p, t) => {
      const s = STATUS[projectStatusOf(p.id)] || STATUS.ended;
      return <HbPill tone={s.tone}>{t(s.label)}</HbPill>;
    },
  },
  { label: '赛道', cell: (p, t) => t(p.sector) },
  { label: '起投门槛', empty: '暂无可供份额', cell: (p, t, o) => minText(o) },
  { label: '持有结构', cell: (p, t, o) => (o ? t(o.structure) : null) },
  {
    label: '风险等级',
    cell: (p, t, o) => {
      if (!o) return null;
      const rank = riskRankOf(o.riskLevel);
      return rank ? `R${rank} · ${t(o.riskLevel)}` : t(o.riskLevel);
    },
  },
  { label: '前端费用', cell: (p, t, o) => (o ? t(o.entryFee) : null) },
  { label: '退出费用', cell: (p, t, o) => (o ? t(o.exitFee) : null) },
];

export default function CompareProjects({ navigate, goBack }) {
  const { t, lang } = useLang();
  // 移除/清空改的是模块数组，React 不会因此重渲染，用一个计数触发
  const [, setTick] = useState(0);
  const items = getCompareProjects();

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

                    {ROWS.map((row) => (
                      <tr key={row.label}>
                        <th scope="row">{t(row.label)}</th>
                        {items.map((p) => {
                          const v = row.cell(p, t, getProjectOffering(p.id));
                          if (v == null) {
                            return (
                              <td key={p.id} className="hb-cmp-na">
                                {row.empty ? t(row.empty) : '—'}
                              </td>
                            );
                          }
                          return <td key={p.id}>{v}</td>;
                        })}
                      </tr>
                    ))}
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
