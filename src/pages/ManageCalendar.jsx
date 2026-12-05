import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  getLiveEvents, getProjectDividends, getHoldings, funds, formatExactAmount,
} from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 投资日历（2026-12-05）
//
// 六类关键日期分散在五个页面里：路演在探索、分红在投资、锁定在基金、结单在资产、
// PI 到期在我的。客户要记日期就得逐页翻。这一页只做聚合，不新增任何事实。
//
// 日期一律从现有记录派生（含今日相对锚点），不写死某一年的演示日期——
// 种子换锚后日历自动跟着走。
const TONE = { event: 'gold', div: 'ok', lock: 'warn', stmt: 'ink', pi: 'ink' };

function pad(n) { return String(n).padStart(2, '0'); }
function iso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function addMonths(dateStr, months) {
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  // 1/31 + 1 个月会滚到 3/3：落回当月最后一天
  if (d.getDate() < day) d.setDate(0);
  return iso(d);
}

export default function ManageCalendar({ goBack }) {
  const { t } = useLang();
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));

  const items = useMemo(() => {
    const list = [];

    getLiveEvents().forEach((e) => {
      if (!e.date) return;
      list.push({
        date: String(e.date).slice(0, 10),
        kind: 'event',
        title: t(e.title) || t('路演'),
        sub: e.time ? String(e.time) : '',
      });
    });

    getProjectDividends().forEach((d) => {
      if (!d.payDate) return;
      list.push({
        date: String(d.payDate).slice(0, 10),
        kind: 'div',
        title: t('{} 分红').replace('{}', d.projectName || ''),
        sub: `HK$ ${formatExactAmount(d.amount)}`,
      });
    });

    getHoldings().forEach((h) => {
      const fund = funds.find((f) => f.id === h.fundId);
      const lockMonths = fund?.lockMonths ?? 0;
      if (!lockMonths || !h.confirmedAt) return;
      const unlock = addMonths(h.confirmedAt, lockMonths);
      if (!unlock) return;
      list.push({
        date: unlock,
        kind: 'lock',
        title: t('{} 锁定期到期').replace('{}', h.fundName || fund?.name || ''),
        sub: t('到期后可申请赎回'),
      });
    });

    // 月度结单：每月 1 日出具上月结单（与后台「结单出具」同口径）
    const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    list.push({
      date: iso(next),
      kind: 'stmt',
      title: t('上月账户结单'),
      sub: t('出具后可在文件中心查看'),
    });

    return list.sort((a, b) => a.date.localeCompare(b.date));
  }, [t, today]);

  const y = cursor.getFullYear();
  const m = cursor.getMonth();
  const first = new Date(y, m, 1);
  const startPad = (first.getDay() + 6) % 7; // 周一为第一列
  const days = new Date(y, m + 1, 0).getDate();

  const monthKey = `${y}-${pad(m + 1)}`;
  const monthItems = items.filter((it) => it.date.startsWith(monthKey));
  const byDay = new Map();
  monthItems.forEach((it) => {
    const d = Number(it.date.slice(8, 10));
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(it.kind);
  });

  const listed = monthItems.length
    ? monthItems
    : items.filter((it) => it.date >= iso(first)).slice(0, 3);

  const weekdays = [t('一'), t('二'), t('三'), t('四'), t('五'), t('六'), t('日')];
  const isThisMonth = y === today.getFullYear() && m === today.getMonth();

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
                {t('投资日历')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-cal-head">
            <button
              type="button" className="hb-cal-nav" aria-label={t('上个月')}
              onClick={() => setCursor(new Date(y, m - 1, 1))}
            >‹</button>
            <b>{y} {t('年')} {m + 1} {t('月')}</b>
            <button
              type="button" className="hb-cal-nav" aria-label={t('下个月')}
              onClick={() => setCursor(new Date(y, m + 1, 1))}
            >›</button>
          </div>

          <div className="hb-cal">
            {weekdays.map((w) => <div className="wd" key={w}>{w}</div>)}
            {Array.from({ length: startPad }).map((_, i) => (
              <div className="d is-out" key={`pad-${i}`}>0</div>
            ))}
            {Array.from({ length: days }).map((_, i) => {
              const day = i + 1;
              const isToday = isThisMonth && day === today.getDate();
              const kinds = [...new Set(byDay.get(day) || [])];
              return (
                <div className={`d${isToday ? ' is-today' : ''}`} key={day}>
                  <span>{day}</span>
                  {kinds.length ? (
                    <em>
                      {kinds.map((k) => <i key={k} className={`i-${TONE[k] || 'ink'}`} />)}
                    </em>
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="hb-cal-legend">
            <span><b className="i-gold" />{t('路演')}</span>
            <span><b className="i-ok" />{t('分红')}</span>
            <span><b className="i-warn" />{t('锁定期到期')}</span>
            <span><b className="i-ink" />{t('结单')}</span>
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">
              {monthItems.length ? t('本月事项') : t('未来事项')}
              <small>{listed.length} {t('项')}</small>
            </div>
            {listed.length === 0 ? (
              <p className="hb-meta-line">{t('暂无安排。')}</p>
            ) : listed.map((it, i) => (
              <div className="hb-kv" key={`${it.date}-${i}`} style={{ alignItems: 'center' }}>
                <span style={{ minWidth: 46, color: 'var(--hb-text)', fontWeight: 600 }}>
                  {it.date.slice(5).replace('-', '/')}
                </span>
                <span style={{ flex: 1, textAlign: 'left' }}>
                  {it.title}
                  {it.sub ? <><br /><small style={{ color: 'var(--hb-muted)' }}>{it.sub}</small></> : null}
                </span>
                <b style={{ fontSize: 'var(--hb-text-2xs)', color: 'var(--hb-muted)', fontWeight: 400 }}>
                  {it.kind === 'event' ? t('路演') : it.kind === 'div' ? t('分红') : it.kind === 'lock' ? t('锁定') : t('结单')}
                </b>
              </div>
            ))}
          </div>

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('日期以各业务页面的记录为准，日历只做汇总。')}
          </p>
        </div>
      </div>
    </div>
  );
}
