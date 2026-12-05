import { ArrowLeft } from 'lucide-react';
import { getCashflowCalendar, formatExactAmount } from '../mock/data';
import { useLang } from '../i18n';
import { HbEmpty } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 资金日历（2026-12-05）
//
// 已并入「日历」：`#cashflow` 路由改由 ManageCalendar(view="cash") 渲染，
// `#calendar/cash` 是新地址。本文件保留不删（与 Wallet.jsx 同例），
// 不要再在这里加功能；改日历请改 ManageCalendar.jsx。
//
// 只回答「未来 12 个月，什么时候会有钱进/出」。数据全部由现有种子派生
// （待派息 / 认购待确权 / 基金开放日），不新增需要运营维护的内容。
// 业务不开展阶段，金额是「预计」，页面必须写明这一点，不能读成承诺。
export default function Cashflow({ goBack }) {
  const { t } = useLang();
  const items = getCashflowCalendar();
  const groups = items.reduce((m, it) => {
    const k = String(it.date).slice(0, 7);
    if (!m[k]) m[k] = [];
    m[k].push(it);
    return m;
  }, {});
  const months = Object.keys(groups).sort();

  return (
    <div className="hb-app">
      <div className="hb-detailbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#asset')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('资金日历')}</span>
      </div>

      <div className="hb-page">
        <p className="hb-p hb-cf-lede">
          {t('未来 12 个月的预计现金流：待派息、认购确权与基金开放日。金额为预计值，以实际发生为准。')}
        </p>

        {months.length === 0 ? (
          <HbEmpty title={t('未来 12 个月没有计划中的现金流')} hint={t('有新的分红、认购或开放日时会出现在这里')} />
        ) : (
          months.map((m) => (
            <section className="hb-cf-month" key={m}>
              <h2 className="hb-cf-month-title">{m}</h2>
              <div className="hb-list">
                {groups[m].map((it, i) => (
                  <div className="hb-listrow hb-cf-row" key={`${m}-${i}`}>
                    <span className="hb-listrow-label">
                      <span className="hb-listrow-title">
                        {it.kind === 'fund'
                          ? `${t(it.fundName)} · ${t('申购开放')}`
                          : it.title}
                      </span>
                      <span className="hb-listrow-sub">
                        {it.date}
                        {it.kind === 'dividend' ? ` · ${t('派息')}` : ''}
                        {it.kind === 'project' ? ` · ${t('预计确权')}` : ''}
                      </span>
                    </span>
                    {it.amount != null ? (
                      <span className={`hb-listrow-value ${it.amount < 0 ? 'hb-cf-out' : 'hb-cf-in'}`}>
                        {it.amount < 0 ? '−' : '+'}
                        {it.currency === 'USD' ? '$' : 'HK$'}
                        {formatExactAmount(Math.abs(it.amount))}
                      </span>
                    ) : (
                      <span className="hb-listrow-value hb-cf-neutral">{t('开放日')}</span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))
        )}

        <p className="hb-small" style={{ marginTop: 'var(--hb-s5)' }}>
          {t('日历只汇总平台内已知的计划事项，不含您在其他机构的现金流。')}
        </p>
      </div>
    </div>
  );
}
