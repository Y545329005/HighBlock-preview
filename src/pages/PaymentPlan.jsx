import { ArrowLeft } from 'lucide-react';
import {
  getProjectOrders, getLiveProjectById, projectTitle,
  formatExactAmount, getManagerForUser, currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 缴款计划（2026-12-05）
//
// 认购签约到确权之间有一个「什么时候扣钱」的空档：订单卡只说待确权，
// 用户不知道钱哪天走。这一页按签约日 + 30 天排出缴款日，已缴的列在下面。
// 全部由 projectOrders 派生，不新增事实。
const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');
function payDate(signedAt) {
  const d = new Date(`${String(signedAt).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const t = new Date(d.getTime() + 30 * DAY);
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
}
const SYM = { USD: '$', CNY: '¥', HKD: 'HK$' };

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

  const renderRow = (o, tone) => (
    <div className="hb-kv" key={o.id} style={{ alignItems: 'flex-start' }}>
      <span style={{ flex: 1, textAlign: 'left' }}>
        <b style={{ fontSize: 'var(--hb-text-base)' }}>{nameOf(o)}</b>
        <br />
        <small style={{ color: 'var(--hb-muted)' }}>
          {o.id} · {o.status === 'pending_confirm' ? `${t('缴款日')} ${payDate(o.signedAt)}` : String(o.confirmedAt || o.refundedAt || o.cancelledAt || '').slice(0, 10)}
        </small>
      </span>
      <span style={{ textAlign: 'right' }}>
        <b style={{ fontSize: 'var(--hb-text-base)', color: tone === 'muted' ? 'var(--hb-muted)' : 'var(--hb-text)' }}>
          {SYM[o.currency] || 'HK$'} {formatExactAmount(o.amount)}
        </b>
        <br />
        <small style={{ color: 'var(--hb-muted)' }}>{t(o.status === 'pending_confirm' ? '待缴款' : o.status === 'confirmed' ? '已缴款' : o.status === 'refunded' ? '已退款' : '已撤销')}</small>
      </span>
    </div>
  );

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#services')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('缴款计划')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-svc-sum">
            <div className="hb-svc-sum-k">{t('待缴款')}</div>
            <div className="hb-svc-sum-v">
              {hasPending
                ? Object.entries(pendingByCcy).map(([c, v]) => (
                  <span key={c} style={{ display: 'block' }}>
                    {SYM[c] || 'HK$'} {formatExactAmount(v)}
                  </span>
                ))
                : t('暂无待缴款')}
            </div>
            <div className="hb-svc-sum-s">
              {hasPending ? `${pending.length} ${t('笔待确权')}` : t('所有认购均已处理')}
            </div>
          </div>

          {hasPending ? (
            <div className="hb-sec">
              <div className="hb-sec-h">
                {t('待缴款')}
                <small>{pending.length} {t('项')}</small>
              </div>
              {pending.map((o) => renderRow(o))}
            </div>
          ) : null}

          {done.length > 0 ? (
            <div className="hb-sec">
              <div className="hb-sec-h">
                {t('已缴款')}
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

          <p className="hb-note" style={{ marginTop: 'var(--hb-s4)' }}>
            {t('缴款日按签约后 30 天排定，实际扣款以确权通知为准；账户余额不足时请提前准备资金。')}
          </p>

          <div className="hb-svc-adv">
            <div className="hb-svc-adv-main">
              <div className="hb-svc-adv-k">{t('需要调整缴款安排？')}</div>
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
