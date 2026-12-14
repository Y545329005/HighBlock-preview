import { ArrowLeft } from 'lucide-react';
import {
  getProjectOrders, getLiveProjectById, projectTitle,
  formatMoney, getManagerForUser, currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 认购进度（2026-12-06 三轮；原「缴款计划」）
//
// 线上认购是「下单即冻结、确权自动扣款」：没有用户另行缴款这一步，
// 所以这一页不再排「签约 + 30 天」的缴款日，只回答「钱冻了没有、到哪一步」。
// 由 projectOrders 派生，不新增事实。
//
// 入口：财富页项目段的待确权行（2026-12-14 起一律进本页，不再按笔数分流）；
// 行内再进回执，按 goBack 回本页。
// 待确权/已确权/已结束三段共用同一行式，行可点、按 goBack 回本页。
const SYM = { USD: 'US$', CNY: 'CN¥', HKD: 'HK$' };

export default function PaymentPlan({ navigate, goBack }) {
  const { t, lang } = useLang();
  const orders = getProjectOrders()
    .slice()
    .sort((a, b) => String(b.signedAt).localeCompare(String(a.signedAt)));
  const pending = orders.filter((o) => o.status === 'pending_confirm');
  const done = orders.filter((o) => o.status === 'confirmed');
  const closed = orders.filter((o) => o.status === 'refunded' || o.status === 'cancelled');
  const manager = getManagerForUser(currentUser.id);

  const pendingByCcy = pending.reduce((acc, o) => {
    acc[o.currency] = (acc[o.currency] || 0) + Number(o.amount || 0);
    return acc;
  }, {});
  const hasPending = pending.length > 0;

  const nameOf = (o) => {
    const p = getLiveProjectById(o.projectId);
    return p ? projectTitle(p, lang) : o.projectId;
  };

  const statusLabel = (o) => {
    if (o.status === 'pending_confirm') return t('待确权');
    if (o.status === 'confirmed') return t('已确权');
    if (o.status === 'refunded') return t('已退款');
    return t('已撤销');
  };

  const subLine = (o) => {
    if (o.status === 'pending_confirm') return `${o.id} · ${t('待定价确权')}`;
    return `${o.id} · ${String(o.confirmedAt || o.refundedAt || o.cancelledAt || '').slice(0, 10)}`;
  };

  const renderRow = (o, tone) => (
    <button
      type="button"
      className="hb-kv hb-kv--tap"
      key={o.id}
      style={{ alignItems: 'flex-start' }}
      onClick={() => navigate(`#subscription-doc/${o.id}`)}
      aria-label={`${nameOf(o)} · ${t('查看回执')}`}
    >
      <span style={{ flex: 1, textAlign: 'left' }}>
        <b style={{ fontSize: 'var(--hb-text-base)' }}>{nameOf(o)}</b>
        <br />
        <small style={{ color: 'var(--hb-muted)' }}>{subLine(o)}</small>
      </span>
      <span style={{ textAlign: 'right' }}>
        <b style={{ fontSize: 'var(--hb-text-base)', color: tone === 'muted' ? 'var(--hb-muted)' : 'var(--hb-text)' }}>
          {SYM[o.currency] || 'HK$'} {formatMoney(o.amount)}
        </b>
        <br />
        <small style={{ color: 'var(--hb-muted)' }}>{statusLabel(o)} ›</small>
      </span>
    </button>
  );

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#invest')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('认购进度')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-svc-sum">
            <div className="hb-svc-sum-k">{t('待确权金额')}</div>
            <div className="hb-svc-sum-v">
              {hasPending
                ? Object.entries(pendingByCcy).map(([c, v]) => (
                  <span key={c} style={{ display: 'block' }}>
                    {SYM[c] || 'HK$'} {formatMoney(v)}
                  </span>
                ))
                : '—'}
            </div>
            <div className="hb-svc-sum-s">
              {hasPending ? `${pending.length} ${t('笔待确权')}` : t('所有认购均已处理')}
            </div>
          </div>

          {hasPending ? (
            <div className="hb-sec">
              <div className="hb-sec-h">
                {t('待确权')}
                <small>{pending.length} {t('项')}</small>
              </div>
              {pending.map((o) => renderRow(o))}
            </div>
          ) : null}

          {done.length > 0 ? (
            <div className="hb-sec">
              <div className="hb-sec-h">
                {t('已确权')}
                <small>{done.length} {t('项')}</small>
              </div>
              {done.map((o) => renderRow(o, 'muted'))}
            </div>
          ) : null}

          {closed.length > 0 ? (
            <div className="hb-sec">
              <div className="hb-sec-h">
                {t('已结束')}
                <small>{closed.length} {t('项')}</small>
              </div>
              {closed.map((o) => renderRow(o, 'muted'))}
            </div>
          ) : null}

          {hasPending ? (
            <p className="hb-note" style={{ marginTop: 'var(--hb-s4)' }}>
              {t('资金已冻结，确权时自动扣款；无需另行缴款。')}
            </p>
          ) : null}

          <div className="hb-svc-adv">
            <div className="hb-svc-adv-main">
              <div className="hb-svc-adv-k">{t('需要调整认购安排？')}</div>
              <div className="hb-svc-adv-n">
                {manager ? `${manager.name} · ${t(manager.role || '专属客户经理')}` : t('专属客户经理')}
              </div>
            </div>
            <button type="button" className="hb-svc-adv-go" onClick={() => navigate('#advisor')}>
              {t('联系顾问')} ›
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
