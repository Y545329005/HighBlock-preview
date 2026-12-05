import { useMemo } from 'react';
import {
  ArrowLeft, Coins, LineChart, Briefcase, FileText, CalendarDays, CircleAlert, Calculator, CalendarClock,
} from 'lucide-react';
import { buildServiceFeed } from '../lib/serviceFeed';
import { getManagerForUser, currentUser } from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 专属服务（2026-12-05）
//
// 这一页不是「功能目录」，是服务动态流：先回答「有没有要我动手的」，
// 再按时间列出平台已经做完的事。目录会随功能增加而膨胀，动态流只会变长。
//
// 两段共用 .hb-task 行样式，与待办中心视觉一致；「待你处理」直接来自
// buildTasks()，数字与待办中心、Profile 角标同源。
const KIND_ICON = {
  task: CircleAlert,
  dividend: Coins,
  nav: LineChart,
  holding: Briefcase,
  statement: FileText,
  event: CalendarDays,
};

export default function ServiceHub({ navigate, goBack }) {
  const { t, lang } = useLang();
  const feed = useMemo(() => buildServiceFeed(t, lang), [t, lang]);
  const manager = getManagerForUser(currentUser.id);

  const renderRow = (it) => {
    const Icon = KIND_ICON[it.kind] || FileText;
    const day = String(it.date || '').slice(5).replace('-', '/');
    return (
      <button type="button" className="hb-task" key={it.id} onClick={() => navigate(it.link)}>
        <span className={`hb-svc-ico is-${it.tone || 'ink'}`} aria-hidden="true">
          <Icon size={15} />
        </span>
        <span className="hb-task-main">
          <b>{it.title}</b>
          {it.detail ? <span>{it.detail}</span> : null}
        </span>
        {day ? <span className="hb-svc-date">{day}</span> : null}
        <span className="hb-task-go" aria-hidden="true">›</span>
      </button>
    );
  };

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
                {t('专属服务')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-svc-sum">
            <div className="hb-svc-sum-k">{t('近一年为你完成')}</div>
            <div className="hb-svc-sum-v">
              {feed.doneCount} <em>{t('件')}</em>
            </div>
            <div className="hb-svc-sum-s">
              {feed.actionCount > 0
                ? `${feed.actionCount} ${t('件待你处理')}`
                : t('暂无待处理事项')}
            </div>
          </div>

          {feed.actions.length > 0 ? (
            <div className="hb-sec">
              <div className="hb-sec-h">
                {t('待你处理')}
                <small>{feed.actions.length} {t('项')}</small>
              </div>
              {feed.actions.map(renderRow)}
            </div>
          ) : null}

          <div className="hb-sec">
            <div className="hb-sec-h">
              {t('已为你完成')}
              <small>{feed.done.length} {t('项')}</small>
            </div>
            {feed.done.length === 0 ? (
              <p className="hb-meta-line">{t('暂无服务记录。')}</p>
            ) : feed.done.map(renderRow)}
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">{t('工具')}</div>
            <button type="button" className="hb-task" onClick={() => navigate('#planning')}>
              <span className="hb-svc-ico is-ink" aria-hidden="true"><Calculator size={15} /></span>
              <span className="hb-task-main">
                <b>{t('财富规划')}</b>
                <span>{t('目标缺口与压力测试')}</span>
              </span>
              <span className="hb-task-go" aria-hidden="true">›</span>
            </button>
            <button type="button" className="hb-task" onClick={() => navigate('#payment-plan')}>
              <span className="hb-svc-ico is-warn" aria-hidden="true"><CalendarClock size={15} /></span>
              <span className="hb-task-main">
                <b>{t('缴款计划')}</b>
                <span>{t('待缴与已缴记录')}</span>
              </span>
              <span className="hb-task-go" aria-hidden="true">›</span>
            </button>
          </div>

          <div className="hb-svc-adv">
            <div className="hb-svc-adv-main">
              <div className="hb-svc-adv-k">{t('有疑问，联系你的客户经理')}</div>
              <div className="hb-svc-adv-n">
                {manager ? `${manager.name} · ${t(manager.role || '专属客户经理')}` : t('专属客户经理')}
              </div>
            </div>
            <button type="button" className="hb-svc-adv-go" onClick={() => navigate('#advisor')}>
              {t('联系顾问')} ›
            </button>
          </div>

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('服务记录由系统按业务发生自动汇总，具体以各业务页面为准。')}
          </p>
        </div>
      </div>
    </div>
  );
}
