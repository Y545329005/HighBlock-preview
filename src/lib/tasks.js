import {
  currentUser, KYC_STATUS, getProjectOrders, myFundOrders, subscriptions,
  getRiskAssessment, getHoldings, funds, getLiveProjectById, projectTitle,
  subscriptionStatusLabels, formatExactAmount,
} from '../mock/data';
import { readAppointments } from './appointments';

// 待办中心（2026-12-05）
//
// 只收「需要用户动手」的事：待确认、待跟进、待签 / 到期、已预约。
// 纯通知（新项目、新路演）不进这里——那是消息中心，不是待办；两边混在一起，
// 待办就会变成一个永远读不完的列表。
//
// 唯一出口：Profile 的角标与 Tasks 页都调 buildTasks()，两处数字不会各算各的。
const DAY = 86400000;

function pad(n) { return String(n).padStart(2, '0'); }
function iso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function daysUntil(dateStr) {
  const target = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today) / DAY);
}
function addMonths(dateStr, months) {
  const d = new Date(`${String(dateStr).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return iso(d);
}

export function buildTasks(t, lang) {
  const uid = currentUser.id;
  const items = [];

  // 1) 认购待确权
  getProjectOrders(uid)
    .filter((o) => o.status === 'pending_confirm')
    .forEach((o) => {
      const project = getLiveProjectById(o.projectId);
      const name = project ? projectTitle(project, lang) : o.projectId;
      items.push({
        id: `po-${o.id}`,
        group: 'todo',
        title: `${t('认购待确权')} · ${name}`,
        sub: `${o.id} · ${o.currency} ${formatExactAmount(o.amount)}`,
        cta: '#invest',
      });
    });

  // 2) 基金申购待确认
  myFundOrders(uid)
    .filter((o) => o.status === 'pending_confirm')
    .forEach((o) => {
      items.push({
        id: `fo-${o.id}`,
        group: 'todo',
        title: `${t('基金申购待确认')} · ${o.fundName || o.fundId}`,
        sub: `${o.id} · ${o.currency} ${formatExactAmount(o.amount)}`,
        cta: '#fund-orders',
      });
    });

  // 3) 咨询待跟进（已提交 / 跟进中）
  subscriptions
    .filter((s) => s.userId === uid && (s.status === 'submitted' || s.status === 'allocated'))
    .forEach((s) => {
      const project = getLiveProjectById(s.projectId);
      const name = project ? projectTitle(project, lang) : s.projectId;
      items.push({
        id: `sub-${s.id}`,
        group: 'todo',
        title: `${t('咨询待跟进')} · ${name}`,
        sub: t(subscriptionStatusLabels[s.status] || ''),
        cta: `#my-subscription/${s.id}`,
      });
    });

  // 4) 风险测评未完成
  if (!getRiskAssessment(uid)) {
    items.push({
      id: 'risk',
      group: 'todo',
      title: t('风险测评未完成'),
      sub: t('完成测评后才能申购基金'),
      cta: '#risk-assessment',
    });
  }

  // 5) 身份认证未通过
  if (currentUser.kyc_status !== KYC_STATUS.APPROVED) {
    items.push({
      id: 'kyc',
      group: 'todo',
      title: t('身份认证未完成'),
      sub: t('认证通过后才能使用资金与申购功能'),
      cta: '#personal-info',
    });
  }

  // 6) PI 资格到期（90 天内）
  const piExpiry = currentUser.pi?.expiresAt;
  const piDays = piExpiry ? daysUntil(piExpiry) : null;
  if (piDays != null && piDays <= 90) {
    items.push({
      id: 'pi',
      group: 'due',
      title: piDays < 0 ? t('专业投资者资格已过期') : t('专业投资者资格即将到期'),
      sub: piExpiry,
      cta: '#personal-info',
    });
  }

  // 7) 基金锁定期 30 天内到期
  getHoldings(uid).forEach((h) => {
    const fund = funds.find((f) => f.id === h.fundId);
    const lockMonths = fund?.lockMonths ?? 0;
    if (!lockMonths || !h.confirmedAt) return;
    const unlock = addMonths(h.confirmedAt, lockMonths);
    if (!unlock) return;
    const d = daysUntil(unlock);
    if (d != null && d >= 0 && d <= 30) {
      items.push({
        id: `lock-${h.id}`,
        group: 'due',
        title: `${t('锁定期即将到期')} · ${h.fundName || fund?.name || ''}`,
        sub: unlock,
        cta: `#fund/${h.fundId}`,
      });
    }
  });

  // 8) 已预约
  readAppointments()
    .filter((a) => a.date && (daysUntil(a.date) ?? -1) >= 0)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
    .forEach((a) => {
      items.push({
        id: `ap-${a.id}`,
        group: 'booked',
        title: `${t('已预约面谈')} · ${a.date}`,
        sub: `${a.time} · ${t(a.topic)}`,
        cta: '#advisor',
      });
    });

  return items;
}
