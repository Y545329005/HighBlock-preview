import { useMemo, useState } from 'react';
import { ArrowLeft, Phone, Mail, MessageCircle } from 'lucide-react';
import { currentUser, platformBrand, formatDateCN } from '../mock/data';
import { useLang } from '../i18n';
import { readAppointments, writeAppointments } from '../lib/appointments';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 我的顾问（2026-12-05）
//
// 「我的」原本只有一行入口 + 联系弹层：能看到电话，但没有「约一个时间」。
// 这一页把线下成单的第一步搬进来——经理资料、可预约时段、议题、预约记录。
//
// 预约只写本机（localStorage），不碰主快照：原型阶段没有排期后端，
// 写进主快照会让演示重置后仍留一条假预约。
const SLOT_TIMES = ['10:00', '11:30', '14:00', '16:00'];
const TOPICS = ['项目咨询', '基金申购', '资产配置'];

function pad(n) { return String(n).padStart(2, '0'); }
function iso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }

export default function Advisor({ navigate, goBack, setToast }) {
  const { t } = useLang();
  const am = currentUser.accountManager;

  const days = useMemo(() => {
    const out = [];
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    while (out.length < 4) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() !== 0 && d.getDay() !== 6) out.push(new Date(d));
    }
    return out;
  }, []);

  const [day, setDay] = useState(() => iso(days[0]));
  const [time, setTime] = useState(SLOT_TIMES[1]);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [booked, setBooked] = useState(readAppointments);

  const weekday = (dateStr) => {
    const wd = new Date(`${dateStr}T00:00:00`).getDay();
    return [t('日'), t('一'), t('二'), t('三'), t('四'), t('五'), t('六')][wd];
  };

  const confirm = () => {
    const next = [
      { id: `ap-${Date.now()}`, date: day, time, topic },
      ...booked,
    ].slice(0, 10);
    writeAppointments(next);
    setBooked(next);
    setToast?.(t('预约已记录，客户经理会在一个工作日内确认。'));
  };

  const cancel = (id) => {
    const next = booked.filter((b) => b.id !== id);
    writeAppointments(next);
    setBooked(next);
  };

  if (!am) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#profile')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('我的顾问')}
              </h1>
            </div>
          </div>
          <p className="hb-meta-line">{t('完成认证后，平台会为您安排专属客户经理。')}</p>
        </div>
      </div>
    );
  }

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
                {t('我的顾问')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-adv-head">
            <div className="hb-adv-avatar" aria-hidden="true">{String(am.name || '·').slice(0, 1)}</div>
            <div>
              <h2>{am.name}</h2>
              <p>{t(am.role)}</p>
              <span className="hb-adv-lic">
                {t('所属持牌法团')} · SFC NO {platformBrand.licenseNo}
              </span>
            </div>
          </div>

          <div className="hb-adv-acts">
            <button type="button" className="hb-adv-btn" onClick={() => navigate('#support')}>
              <MessageCircle size={15} aria-hidden="true" style={{ marginRight: 6 }} />
              {t('发消息')}
            </button>
            <a className="hb-adv-btn ghost" href={`tel:${String(am.phone || '').replace(/\s/g, '')}`}>
              <Phone size={15} aria-hidden="true" style={{ marginRight: 6 }} />
              {t('打电话')}
            </a>
          </div>
          <div className="hb-kv">
            <span><Mail size={13} aria-hidden="true" style={{ marginRight: 6 }} />{t('电邮')}</span>
            <b style={{ fontSize: 'var(--hb-text-sm)' }}>{am.email}</b>
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">{t('预约面谈')}</div>
            <div className="hb-adv-days">
              {days.map((d) => {
                const v = iso(d);
                return (
                  <button
                    key={v}
                    type="button"
                    className={`hb-adv-day${day === v ? ' is-on' : ''}`}
                    onClick={() => setDay(v)}
                  >
                    <em>{t('周')}{weekday(v)}</em>
                    <b>{d.getDate()}</b>
                  </button>
                );
              })}
            </div>
            <div className="hb-adv-slots">
              {SLOT_TIMES.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`hb-adv-slot${time === s ? ' is-on' : ''}`}
                  onClick={() => setTime(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <p className="hb-meta-line" style={{ margin: 'var(--hb-s3) 0 0' }}>{t('议题')}</p>
            <div className="hb-adv-topic">
              {TOPICS.map((x) => (
                <button
                  key={x}
                  type="button"
                  className={`hb-docs-chip${topic === x ? ' is-on' : ''}`}
                  onClick={() => setTopic(x)}
                >
                  {t(x)}
                </button>
              ))}
            </div>
            <button type="button" className="hb-ann-share" onClick={confirm}>
              {t('确认预约')}
            </button>
          </div>

          {booked.length ? (
            <div className="hb-sec">
              <div className="hb-sec-h">{t('预约记录')}<small>{booked.length}</small></div>
              {booked.map((b) => (
                <div className="hb-kv" key={b.id} style={{ alignItems: 'center' }}>
                  <span style={{ color: 'var(--hb-text)', fontWeight: 600 }}>
                    {formatDateCN(b.date)} {b.time}
                  </span>
                  <span style={{ flex: 1, textAlign: 'left' }}>{t(b.topic)}</span>
                  <button
                    type="button"
                    className="hb-textbtn"
                    onClick={() => cancel(b.id)}
                  >{t('取消')}</button>
                </div>
              ))}
            </div>
          ) : null}

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('预约只代表面谈时间，不代表任何产品额度或成交安排。')}
          </p>
        </div>
      </div>
    </div>
  );
}
