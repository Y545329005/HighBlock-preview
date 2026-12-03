import { ArrowLeft, User, Building2, Zap } from 'lucide-react';
import {
  getLiveProjectById,
  formatCurrency,
  formatISODateTime,
  historyTypeLabels,
  actorLabels,
  subscriptionStatusLabels,
  subscriptions,
} from '../mock/data';
import SubscriptionMilestone from '../components/SubscriptionMilestone';
import { useLang } from '../i18n';
import { HbButton, HbFacts, HbPill } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 操作执行方图标（审计凭证：谁执行了该动作）
const actorIcons = { user: User, platform: Building2, system: Zap };

// 2026-12-03：allocated 是「跟进中」，用金（进行中）而不是绿（完成）
const statusTone = (status) =>
  status === 'signed' ? 'ok' : status === 'unallocated' ? 'plain' : 'gold';

// 咨询记录（2026-12-01 按稿重做）：只读历史单，版式与「我的」其它子页一致。
// 2026-10-22 RO 整改：不展示「我的位次」（排位属竞争性招揽语义）。
export default function MySubscription({ id, navigate, goBack }) {
  const { t } = useLang();
  const subRecord = subscriptions.find((s) => s.id === id);

  if (!subRecord) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-sticky">
            <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
              <div className="hb-titlegroup">
                <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
                  <ArrowLeft size={20} />
                </button>
                <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>{t('咨询记录')}</h1>
              </div>
            </div>
          </div>
          <div className="hb-body">
            <p className="hb-p">{t('未找到该咨询记录')}</p>
          </div>
        </div>
      </div>
    );
  }

  // 前台只读已发布版本：项目下架/未发布时 project 为空，页头仍展示咨询记录，CTA 自动隐藏
  const project = getLiveProjectById(subRecord.projectId);

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack(`#project/${subRecord.projectId}`)}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-subtitle">{subRecord.projectName}</h1>
            </div>
            <HbPill tone={statusTone(subRecord.status)}>
              {t(subscriptionStatusLabels[subRecord.status] || subscriptionStatusLabels.submitted)}
            </HbPill>
          </div>
        </div>

        <div className="hb-body">
          <HbFacts
            items={[
              {
                label: t('意向档位'),
                value: (subRecord.amount || 0) > 0 ? `HK$ ${formatCurrency(subRecord.amount || 0)}` : t('无意向'),
              },
              { label: t('提交时间'), value: formatISODateTime(subRecord.createdAt) },
            ]}
          />

          <div className="hb-milestone">
            <SubscriptionMilestone status={subRecord.status} />
          </div>

          {subRecord.status === 'allocated' ? (
            <>
              <h2 className="hb-h2">{t('后续安排')}</h2>
              <p className="hb-p">{t('如需进一步了解或推进后续安排，专属客户经理将全程协助并线下与您联系。')}</p>
            </>
          ) : null}

          {subRecord.history && subRecord.history.length > 0 ? (
            <>
              <h2 className="hb-h2">{t('操作历史')}</h2>
              <ol className="hb-timeline">
                {subRecord.history.map((h, i) => {
                  const Icon = actorIcons[h.actor] || Zap;
                  return (
                    <li key={i} className="hb-timeline-row">
                      <span className="hb-timeline-icon"><Icon size={13} aria-hidden="true" /></span>
                      <div>
                        <div className="hb-timeline-head">
                          <span>
                            {t(actorLabels[h.actor]) || h.actor} · {t(historyTypeLabels[h.type]) || h.type}
                          </span>
                          <span className="hb-small">{formatISODateTime(h.timestamp)}</span>
                        </div>
                        <div className="hb-timeline-body">
                          <span>{t(h.note)}</span>
                          {h.amount !== undefined && h.amount !== 0 ? (
                            <strong className={h.amount > 0 ? 'hb-amount-pos' : 'hb-amount-neg'}>
                              {h.amount > 0 ? '+' : ''}HK$ {formatCurrency(Math.abs(h.amount || 0))}
                            </strong>
                          ) : null}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : null}

          {project ? (
            <div style={{ marginTop: 'var(--hb-s5)' }}>
              <HbButton block variant="outline" onClick={() => navigate(`#project/${project.id}`)}>
                {t('查看项目详情')}
              </HbButton>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
