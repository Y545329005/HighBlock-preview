import { useMemo, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  getFavoriteProjects, getViewedProjects, getMyRegistrations, getProjectPortfolio,
  getProjectDividends, subscriptions, fundOrders, currentUser, platformBrand,
} from '../mock/data';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 年度投资足迹（2026-12-05）
//
// 年终回看是留存动作，不是收益宣传：只统计「参与过什么」，不出现金额、收益率、
// 排名或与他人比较。分享卡同理——能分享的是参与密度，不是业绩。
//
// 数据全部来自已有记录（浏览 / 关注 / 报名 / 咨询 / 持仓 / 分红 / 基金交易），
// 同一年内去重后按月聚合，不做任何补零以外的加工。
export default function AnnualReview({ goBack, setToast }) {
  const { t } = useLang();
  const year = new Date().getFullYear();
  const uid = currentUser.id;

  const data = useMemo(() => {
    const favorites = getFavoriteProjects();
    const views = getViewedProjects();
    const regs = getMyRegistrations();
    const consults = subscriptions.filter((s) => s.userId === uid);
    const portfolio = getProjectPortfolio();
    const dividends = getProjectDividends();
    const orders = fundOrders.filter((o) => o.userId === uid && String(o.confirmedAt || '').slice(0, 4) === String(year));

    const months = Array.from({ length: 12 }, () => 0);
    const bump = (dateStr) => {
      const s = String(dateStr || '');
      if (s.slice(0, 4) !== String(year)) return;
      const m = Number(s.slice(5, 7));
      if (m >= 1 && m <= 12) months[m - 1] += 1;
    };
    getViewedProjects().forEach((r) => bump(r.view?.at || r.at));
    regs.forEach((r) => bump(r.registeredAt));
    dividends.forEach((d) => bump(d.payDate));
    orders.forEach((o) => bump(o.confirmedAt));

    return {
      favorites: favorites.length,
      views: views.length,
      regs: regs.length,
      consults: consults.length,
      holdings: portfolio.rows.length,
      dividends: dividends.length,
      months,
    };
  }, [uid, year]);

  const maxMonth = Math.max(1, ...data.months);
  const peak = data.months.indexOf(Math.max(...data.months));
  const [showCard, setShowCard] = useState(false);

  const copyCard = async () => {
    const lines = [
      `${platformBrand.nameZh} · ${year} ${t('年度投资足迹')}`,
      `${t('关注项目')} ${data.favorites}`,
      `${t('参加路演')} ${data.regs}`,
      `${t('发起咨询')} ${data.consults}`,
      `${t('在持项目')} ${data.holdings}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setToast?.(t('已复制分享文案'));
    } catch (e) {
      setToast?.(t('复制失败，请长按选择'));
    }
  };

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
                {t('年度投资足迹')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-ann-year">
            <b>{year}</b>
            <span>{t('这一年的参与记录')}</span>
          </div>

          <div className="hb-ann-stats">
            <div className="hb-ann-stat"><b>{data.favorites}</b><span>{t('关注项目')}</span></div>
            <div className="hb-ann-stat"><b>{data.views}</b><span>{t('浏览档案')}</span></div>
            <div className="hb-ann-stat"><b>{data.regs}</b><span>{t('参加路演')}</span></div>
            <div className="hb-ann-stat"><b>{data.consults}</b><span>{t('发起咨询')}</span></div>
            <div className="hb-ann-stat"><b>{data.holdings}</b><span>{t('在持项目')}</span></div>
            <div className="hb-ann-stat"><b>{data.dividends}</b><span>{t('分红记录')}</span></div>
          </div>

          <div className="hb-sec">
            <div className="hb-sec-h">{t('全年参与节奏')}</div>
            <div className="hb-ann-chart">
              {data.months.map((v, i) => (
                <i
                  key={i}
                  className={i === peak && data.months[i] > 0 ? 'hi' : undefined}
                  style={{ height: `${Math.max(4, (v / maxMonth) * 100)}%` }}
                  title={`${i + 1}${t('月')} · ${v}`}
                />
              ))}
            </div>
            <div className="hb-ann-months">
              {data.months.map((_, i) => <span key={i}>{i + 1}</span>)}
            </div>
            <p className="hb-meta-line" style={{ marginTop: 'var(--hb-s2)' }}>
              {t('按月统计浏览、路演、分红与基金交易。')}
            </p>
          </div>

          <button type="button" className="hb-ann-share" onClick={() => setShowCard((v) => !v)}>
            {showCard ? t('收起分享卡') : t('生成分享卡')}
          </button>

          {showCard ? (
            <div className="hb-ann-card">
              <div className="brand">{platformBrand.nameZh.toUpperCase()} · {year}</div>
              <h3>{t('年度投资足迹')}</h3>
              <div className="row"><span>{t('关注项目')}</span><b>{data.favorites}</b></div>
              <div className="row"><span>{t('参加路演')}</span><b>{data.regs}</b></div>
              <div className="row"><span>{t('发起咨询')}</span><b>{data.consults}</b></div>
              <div className="row"><span>{t('在持项目')}</span><b>{data.holdings}</b></div>
              <button type="button" className="hb-ann-share" style={{ marginTop: 14 }} onClick={copyCard}>
                {t('复制分享文案')}
              </button>
            </div>
          ) : null}

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('只统计参与记录，不含金额与收益，也不与其他用户比较。')}
          </p>
        </div>
      </div>
    </div>
  );
}
