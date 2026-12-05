import { ArrowLeft, ChevronRight } from 'lucide-react';
import { buildTasks } from '../lib/tasks';
import { useLang } from '../i18n';
import { HbButton, HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 待办中心（2026-12-05）
//
// 这个 App 一直缺「行动」层：订单待确认在投资页、咨询进度在咨询记录、PI 到期在个人资料、
// 预约在顾问页——用户得知道去哪找。这一页只收「需要用户动手」的事，按紧急度分组。
//
// 与消息中心的边界：通知是「发生了什么」，待办是「你要做什么」。
// 新项目、新路演这类纯告知不进这里，否则待办会变成永远读不完的列表。
const GROUPS = ['todo', 'due', 'booked'];

export default function Tasks({ navigate, goBack }) {
  const { t, lang } = useLang();
  const items = buildTasks(t, lang);

  const groupLabel = {
    todo: t('待处理'),
    due: t('即将到期'),
    booked: t('已预约'),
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
                {t('待办中心')}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{items.length} {t('项')}</span>
          </div>
        </div>

        <div className="hb-body">
          {items.length === 0 ? (
            <HbEmpty
              title={t('没有待处理的事项')}
              hint={t('订单、咨询、资格到期与预约都会出现在这里')}
            >
              <div style={{ marginTop: 'var(--hb-s5)' }}>
                <HbButton variant="outline" onClick={() => navigate('#projects')}>
                  {t('去看项目')}
                </HbButton>
              </div>
            </HbEmpty>
          ) : GROUPS.map((g) => {
            const list = items.filter((i) => i.group === g);
            if (!list.length) return null;
            return (
              <section className="hb-sec" key={g}>
                <div className="hb-sec-h">{groupLabel[g]}<small>{list.length}</small></div>
                {list.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="hb-task"
                    onClick={() => navigate(item.cta)}
                  >
                    <span className="hb-task-main">
                      <b>{item.title}</b>
                      {item.sub ? <span>{item.sub}</span> : null}
                    </span>
                    <ChevronRight size={15} className="hb-task-go" aria-hidden="true" />
                  </button>
                ))}
              </section>
            );
          })}

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('这里只列需要你处理的事项；新项目与新路演在消息中心通知。')}
          </p>
        </div>
      </div>
    </div>
  );
}
