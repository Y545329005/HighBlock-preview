import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  getLiveEvents, getProjectDividends, getHoldings, funds, formatExactAmount,
  getCashflowCalendar,
} from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 日历（2026-12-05；同日合并「资金日历」）
//
// 原先两个日历：投资日历管事件（路演/分红/锁定/结单），资金日历管金额（派息/确权/开放日）。
// 功能不重复，但入口重复——用户打开前不知道去哪个。现在一页两档：
//   事项 = 事件与到期日；现金流 = 未来 12 个月的钱进/出。
// 月历、翻月、空态共用一套，只有数据与右侧列不同。
//
// 日期一律从现有记录派生（含今日相对锚点），不写死某一年的演示日期。
const TONE = {
  event: 'gold', div: 'ok', lock: 'warn', stmt: 'ink',
  dividend: 'ok', project: 'warn', fund: 'gold',
};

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

export default function ManageCalendar({ view, from, goBack }) {
  const { t, lang } = useLang();
  const today = new Date();
  const [tab, setTab] = useState(view === 'cash' ? 'cash' : 'events');
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const backTo = from === 'asset' ? '#asset' : '#profile';

  const eventItems = useMemo(() => {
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

  const cashItems = useMemo(() => getCashflowCalendar().map((it) => ({
    date: String(it.date).slice(0, 10),
    kind: it.kind,
    title: it.kind === 'fund'
      ? `${t(it.fundName)} · ${t('申购开放')}`
      : it.title,
    // 基金开放日没有金额：副行留空，右侧只写一次「开放日」，避免同一行重复两遍。
    sub: it.kind === 'dividend' ? t('派息')
      : it.kind === 'project' ? t('预计确权') : '',
    amount: it.amount,
    currency: it.currency,
  })), [t]);

  const items = tab === 'cash' ? cashItems : eventItems;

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

  const weekdays = lang === 'en'
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : [t('一'), t('二'), t('三'), t('四'), t('五'), t('六'), t('日')];
  // 英文不拼「2026 Year 12 /」：用本地月份名；中文保持「2026 年 12 月」。
  const monthTitle = lang === 'en'
    ? new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : `${y} ${t('年')} ${m + 1} ${t('月')}`;
  const isThisMonth = y === today.getFullYear() && m === today.getMonth();

  const kindLabel = (it) => {
    if (tab === 'cash') return it.kind === 'fund' ? t('开放日') : it.sub;
    return it.kind === 'event' ? t('路演')
      : it.kind === 'div' ? t('分红')
        : it.kind === 'lock' ? t('锁定') : t('结单');
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack(backTo)}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('日历')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-docs-filter" style={{ marginTop: 0 }}>
            <button
              type="button"
              className={`hb-docs-chip${tab === 'events' ? ' is-on' : ''}`}
              onClick={() => setTab('events')}
            >{t('投资事项')}</button>
            <button
              type="button"
              className={`hb-docs-chip${tab === 'cash' ? ' is-on' : ''}`}
              onClick={() => setTab('cash')}
            >{t('现金流')}</button>
          </div>

          <div className="hb-cal-head">
            <button
              type="button" className="hb-cal-nav" aria-label={t('上个月')}
              onClick={() => setCursor(new Date(y, m - 1, 1))}
            >‹</button>
            <b>{monthTitle}</b>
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
            {tab === 'cash' ? (
              <>
                <span><b className="i-ok" />{t('派息')}</span>
                <span><b className="i-warn" />{t('预计确权')}</span>
                <span><b className="i-gold" />{t('开放日')}</span>
              </>
            ) : (
              <>
                <span><b className="i-gold" />{t('路演')}</span>
                <span><b className="i-ok" />{t('分红')}</span>
                <span><b className="i-warn" />{t('锁定期到期')}</span>
                <span><b className="i-ink" />{t('结单')}</span>
              </>
            )}
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">
              {monthItems.length
                ? (tab === 'cash' ? t('本月现金流') : t('本月事项'))
                : (tab === 'cash' ? t('未来现金流') : t('未来事项'))}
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
                {tab === 'cash' && it.amount != null ? (
                  <b
                    className={it.amount < 0 ? 'hb-amount-neg' : 'hb-amount-pos'}
                    style={{ fontSize: 'var(--hb-text-xs)', fontWeight: 700 }}
                  >
                    {it.amount < 0 ? '−' : '+'}
                    {it.currency === 'USD' ? '$' : 'HK$'}
                    {formatExactAmount(Math.abs(it.amount))}
                  </b>
                ) : (
                  <b style={{ fontSize: 'var(--hb-text-2xs)', color: 'var(--hb-muted)', fontWeight: 400 }}>
                    {kindLabel(it)}
                  </b>
                )}
              </div>
            ))}
          </div>

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {tab === 'cash'
              ? t('金额为预计值，以实际发生为准；只汇总平台内已知事项。')
              : t('日期以各业务页面的记录为准，日历只做汇总。')}
          </p>
        </div>
      </div>
    </div>
  );
}
