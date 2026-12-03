import { ArrowLeft } from 'lucide-react';
import { getMyRegistrations, isEventLive, isEventOverdue } from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 我的 · 我的路演（2026-12-02）
//
// 「我的」金刚区第三格的落点：这里只列自己报过名的场次，回答「我报了哪几场、什么时候」。
// 「已报名」是这页的前提，不逐行重复；行尾给的是这场活动此刻的状态（进行中 / 即将开始 / 已结束），
// 与路演列表同一口径（isEventLive + isEventOverdue，结束判定独立于后台 status）。
//
// 不在这里复刻路演卡片（封面 + 人数 + 地址）：报名列表要的是「扫一眼下一场是什么时候」，
// 详情在活动页。
export default function MyEvents({ navigate, goBack }) {
  const { t, lang } = useLang();
  const list = getMyRegistrations();

  const dateLine = (e) => {
    const d =
      lang === 'en'
        ? `${e.date.slice(5, 7)}/${e.date.slice(8, 10)}`
        : `${e.date.slice(5, 7)}${t('月')}${e.date.slice(8, 10)}${t('日')}`;
    const [start, end] = String(e.time || '').split('-');
    return end ? `${d} · ${start}–${end}` : `${d} · ${start}`;
  };

  const stateOf = (e) => {
    if (isEventLive(e)) return { label: t('进行中'), tone: 'warn' };
    if (e.status === 'past' || isEventOverdue(e)) return { label: t('已结束'), tone: null };
    return { label: t('即将开始'), tone: 'gold' };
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
                {t('我的路演')}
              </h1>
            </div>
            {list.length > 0 ? <span className="hb-small hb-detailbar-end">{t('{} 场').replace('{}', list.length)}</span> : null}
          </div>
        </div>

        <div className="hb-body">
          {list.length === 0 ? (
            <HbEmpty title={t('还没有报名的路演')} hint={t('报名过的场次会出现在这里，含入场凭证码')}>
              <div style={{ marginTop: 'var(--hb-s5)' }}>
                <HbButton variant="outline" onClick={() => navigate('#events')}>
                  {t('去看路演')}
                </HbButton>
              </div>
            </HbEmpty>
          ) : (
            <div className="hb-records">
              {list.map((r) => {
                const st = stateOf(r.event);
                return (
                  <button
                    key={r.id}
                    type="button"
                    className="hb-record"
                    onClick={() => navigate(`#event/${r.event.id}`)}
                    aria-label={t(r.event.title)}
                  >
                    <span className="hb-record-main">
                      <span className="hb-record-title">{t(r.event.title)}</span>
                      <span className="hb-record-sub">
                        {dateLine(r.event)} · {r.event.type === 'online' ? t('线上会议') : t('线下活动')}
                        {r.reviewStatus === 'pending'
                          ? ` · ${t('待客户经理审核')}`
                          : r.reviewStatus === 'rejected'
                            ? ` · ${t('报名未通过')}`
                            : ''}
                      </span>
                    </span>
                    <span className="hb-listrow-state" data-tone={st.tone || undefined}>
                      {st.label}
                    </span>
                    <span className="hb-listrow-chevron" aria-hidden="true">›</span>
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
