import {
  getProjectDividends, getProjectPortfolio, getFundPortfolio, getLiveEvents,
  formatExactAmount, formatShares,
} from '../mock/data';
import { buildTasks } from './tasks';

// 服务动态流（2026-12-05）
//
// 差的是什么：事件早就散在系统里（分红、净值、持仓估值、结单、路演），
// 但没有一条时间线把它们串起来，用户要逐页翻才知道「平台为我做了什么」。
// 这一层只做聚合，不新增任何事实。
//
// 「待你处理」直接调 buildTasks()，与待办中心、Profile 角标同一份真相——
// 自己再算一遍就会出现「动态流说 2 件、待办说 3 件」。
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function buildServiceFeed(t, lang) {
  const actions = buildTasks(t, lang).map((x) => ({
    id: x.id,
    kind: 'task',
    title: x.title,
    detail: x.sub,
    link: x.cta,
    tone: 'warn',
  }));

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = iso(today);
  const done = [];

  // 1) 项目分红：待发放也算「已完成的事」——钱会自动到账，不需要用户动手
  getProjectDividends().forEach((d) => {
    const paid = d.status === 'paid';
    done.push({
      id: `div-${d.id}`,
      kind: 'dividend',
      date: String(d.payDate).slice(0, 10),
      title: `${t('项目分红')} · ${t(d.projectName) || d.projectName}`,
      detail: `${paid ? t('已发放') : t('待发放')} · HK$ ${formatExactAmount(d.amount)}`,
      tone: paid ? 'success' : 'gold',
      link: `#distribution/${d.id}`,
    });
  });

  // 2) 基金净值披露（有基金持仓时）
  const fp = getFundPortfolio();
  if (fp.rows.length) {
    const last = new Date(today);
    last.setDate(last.getDate() - 2);
    done.push({
      id: 'nav-weekly',
      kind: 'nav',
      date: iso(last),
      title: t('基金净值已更新'),
      detail: `${fp.rows.length} ${t('只基金')} · ${t('每周披露')}`,
      tone: 'ink',
      link: '#asset',
    });
  }

  // 3) 项目持仓估值更新（getHoldings 是基金持仓，项目持仓在 getProjectPortfolio）
  getProjectPortfolio().rows.forEach((h) => {
    if (!h.lastUpdated) return;
    done.push({
      id: `hold-${h.id}`,
      kind: 'holding',
      date: String(h.lastUpdated).slice(0, 10),
      title: `${t('持仓估值更新')} · ${t(h.projectName) || h.projectName}`,
      detail: `${formatShares(h.shares)} · ${t('投后跟踪')}`,
      tone: 'ink',
      link: `#holding/${h.projectId}`,
    });
  });

  // 4) 月度结单：每月 1 日出具上月结单
  done.push({
    id: 'stmt-monthly',
    kind: 'statement',
    date: iso(new Date(today.getFullYear(), today.getMonth(), 1)),
    title: t('上月账户结单'),
    detail: t('已出具，可在文件中心查看'),
    tone: 'ink',
    link: '#documents',
  });

  // 5) 已结束的路演
  getLiveEvents().forEach((e) => {
    const date = String(e.date || '').slice(0, 10);
    if (!date || date >= todayStr) return;
    done.push({
      id: `ev-${e.id}`,
      kind: 'event',
      date,
      title: t('路演已结束'),
      detail: t(e.title) || '',
      tone: 'gold',
      link: `#event/${e.id}`,
    });
  });

  // 6) 投后简报：有项目持仓时按最新估值日出简报
  const projectRows = getProjectPortfolio().rows;
  if (projectRows.length) {
    const latest = projectRows
      .map((h) => String(h.lastUpdated || '').slice(0, 10))
      .filter(Boolean)
      .sort()
      .pop();
    done.push({
      id: 'briefing',
      kind: 'report',
      date: latest || todayStr,
      title: t('投后简报已更新'),
      detail: t('持仓、收益来源与本期事件'),
      tone: 'gold',
      link: '#briefing',
    });
  }

  done.sort((a, b) => b.date.localeCompare(a.date));

  return {
    actions,
    done,
    actionCount: actions.length,
    doneCount: done.length,
  };
}
