import { ArrowLeft } from 'lucide-react';
import {
  currentUser, subscriptions, getLiveProjectById, projectTitle,
  subscriptionStatusLabels, formatCurrency,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbEmpty, HbPill } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 咨询记录（2026-12-05）：从财富页移出，现由「我的 → 服务与记录」进入（2026-12-06 二轮）。
//
// 咨询是服务过程，不是持仓——放在投资台账里，读者会以为「咨询」也是资产的一种。
// 这一页回答「我和哪些项目谈过、谈到哪一步」，与财富页的「投了什么」分开。
// 只读列表，详情仍走 #my-subscription/:id（原有页面，不动）。

const SUB_TONE = { submitted: 'gold', allocated: 'gold', signed: 'ok', unallocated: 'plain' };
const shortDate = (v) => String(v || '').slice(0, 10);

export default function Inquiries({ navigate, goBack }) {
  const { t, lang } = useLang();

  const records = subscriptions
    .filter((s) => s.userId === currentUser.id)
    .slice()
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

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
                {t('咨询记录')}
              </h1>
            </div>
            {records.length > 0 ? <span className="hb-small hb-detailbar-end">{records.length} {t('条')}</span> : null}
          </div>
        </div>

        <div className="hb-body">
          {records.length === 0 ? (
            <HbEmpty title={t('还没有咨询记录')} hint={t('在项目档案里提交咨询后，这里会显示进度')} />
          ) : (
            <div className="hb-sublist">
              {records.map((rec) => {
                const project = getLiveProjectById(rec.projectId);
                const name = project ? projectTitle(project, lang) : rec.projectName;
                return (
                  <button
                    key={rec.id}
                    type="button"
                    className="hb-actcard"
                    onClick={() => navigate(`#my-subscription/${rec.id}`)}
                  >
                    <span className="hb-actcard-main">
                      <span className="hb-actcard-title">{name}</span>
                      <span className="hb-actcard-meta">
                        <HbPill tone={SUB_TONE[rec.status] || 'plain'}>
                          {t(subscriptionStatusLabels[rec.status] || subscriptionStatusLabels.submitted)}
                        </HbPill>
                        <span className="hb-actcard-when">
                          {Number(rec.amount) > 0 ? `HK$ ${formatCurrency(Number(rec.amount))} · ` : ''}
                          {shortDate(rec.createdAt)}
                        </span>
                      </span>
                    </span>
                    <span className="hb-actcard-go">{t('记录')} ›</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
