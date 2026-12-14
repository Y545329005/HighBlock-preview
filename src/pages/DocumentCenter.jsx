import { useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import {
  myFundStatements, getMonthlyStatements, agreements, currentUser,
  ciesDocRequestsOf, ciesDocTypeOf, CIES_DOC_STATUS,
} from '../mock/data';
import { useLang } from '../i18n';
import { isFeatureHidden } from '../mock/features';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 文件中心（2026-12-05）
//
// 只收「用户自己的文件」：已签署/已接受的协议、基金结单、账户月报。
// 公司简介 / 牌照资料 / 隐私政策属平台披露，入口在「关于」；专业投资者定义在路演报名处；
// 招募书属产品资料，入口在基金详情——都不在个人文件中心重复出现。
//
// 这一页只做索引与跳转，不复制文件、不另存一份正文。
// 排序口径：按出具/生效日期倒序；同一月内不再二次排序，保持稳定。
const KINDS = ['all', 'agreement', 'statement', 'report', 'cies'];

// 用户侧协议白名单（2026-12-05 标注）：只留用户签署或接受过的文本。
// 新增协议时先判断它是不是「用户自己的文件」，再决定加不加进来。
const USER_AGREEMENT_IDS = new Set([
  'user-agreement',
  'risk-disclosure',
  'pi-terms',
  'bank-card-service',
  'pi-declaration',
  'mandate-agreement',
]);

export default function DocumentCenter({ navigate, goBack }) {
  const { t, lang } = useLang();
  const [kind, setKind] = useState('all');
  const [q, setQ] = useState('');

  const docs = useMemo(() => {
    const list = [];

    agreements.forEach((a) => {
      // 平台披露类（公司简介 / 牌照 / 隐私 / PI 定义）不进个人文件中心
      if (!USER_AGREEMENT_IDS.has(a.id)) return;
      // 委托账户整块隐藏时，其协议不能从文件中心漏出来（其它入口已按同一开关下线）
      if (isFeatureHidden('mandate') && a.id === 'mandate-agreement') return;
      list.push({
        id: `agr-${a.id}`,
        kind: 'agreement',
        title: a.title?.[lang] || a.title?.['zh-HK'] || a.id,
        meta: `${t('版本')} ${a.version}`,
        date: String(a.effectiveAt || '').slice(0, 10),
        target: '#about',
        icon: 'TXT',
      });
    });

    myFundStatements().forEach((s) => {
      list.push({
        id: `st-${s.id}`,
        kind: 'statement',
        // tradeType 是简体原始值，必须过 t()，否则繁中页会掉出「认购 / 赎回」
        title: `${s.type === 'trade' ? t(s.tradeType || '交易') : t('账户')} · ${s.fundName || ''}`,
        meta: s.statementNo || '',
        date: String(s.confirmedAt || s.date || '').slice(0, 10),
        target: `#fund-statement/${s.id}`,
        icon: 'PDF',
      });
    });

    getMonthlyStatements(currentUser.id).forEach((s) => {
      list.push({
        id: `ms-${s.id}`,
        kind: 'report',
        title: `${t('账户结单')} · ${s.period}`,
        meta: s.provisional ? t('暂定版') : t('正式版'),
        date: String(s.issuedAt || `${s.period}-01`).slice(0, 10),
        target: '#fund-statements',
        icon: 'PDF',
      });
    });

    // 投资移民配套（2026-12-10）：已签发/已寄出的交易文件进文件中心；待签发的不出现。
    ciesDocRequestsOf().forEach((r) => {
      if (![CIES_DOC_STATUS.ISSUED, CIES_DOC_STATUS.SENT].includes(r.status)) return;
      list.push({
        id: `cies-${r.id}`,
        kind: 'cies',
        title: `${t(ciesDocTypeOf(r.type)?.label || r.type)} · ${r.periodLabel}`,
        meta: r.docNo || '',
        date: String(r.issuedAt || r.createdAt).slice(0, 10),
        target: `#cies-doc/${r.id}`,
        icon: 'PDF',
      });
    });

    return list.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }, [lang, t]);

  const filtered = docs.filter((d) => {
    if (kind !== 'all' && d.kind !== kind) return false;
    if (q.trim() && !`${d.title} ${d.meta}`.toLowerCase().includes(q.trim().toLowerCase())) return false;
    return true;
  });

  const grouped = [];
  filtered.forEach((d) => {
    const key = d.date ? d.date.slice(0, 7) : t('未标注日期');
    const last = grouped[grouped.length - 1];
    if (last && last.key === key) last.items.push(d);
    else grouped.push({ key, items: [d] });
  });

  const countOf = (k) => (k === 'all' ? docs.length : docs.filter((d) => d.kind === k).length);
  const kindLabel = (k) => ({
    all: t('全部'), agreement: t('协议'), statement: t('结单'),
    report: t('月报'), cies: t('投资移民'),
  }[k]);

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
                {t('文件中心')}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{docs.length} {t('份文件')}</span>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-searchwrap">
            <div className="hb-quicksearch">
              <Search size={15} aria-hidden="true" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t('搜索文件名称')}
                aria-label={t('搜索文件名称')}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>

          <div className="hb-docs-filter">
            {KINDS.filter((k) => k === 'all' || countOf(k) > 0).map((k) => (
              <button
                key={k}
                type="button"
                className={`hb-docs-chip${kind === k ? ' is-on' : ''}`}
                onClick={() => setKind(k)}
              >
                {kindLabel(k)} {countOf(k)}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div style={{ paddingTop: 'var(--hb-s7)' }}>
              <p className="hb-meta-line">{t('没有找到相关文件。')}</p>
            </div>
          ) : grouped.map((g) => (
            <div key={g.key}>
              <div className="hb-docs-group">{g.key}</div>
              {g.items.map((d) => (
                <button
                  type="button"
                  className="hb-docrow2"
                  key={d.id}
                  onClick={() => navigate(d.target)}
                >
                  <span className="hb-docico">{d.icon}</span>
                  <span className="hb-docmain">
                    <p>{d.title}</p>
                    <span>
                      {d.date || t('常备文件')}
                      {d.meta ? ` · ${d.meta}` : ''}
                    </span>
                  </span>
                  <span className="hb-docchev" aria-hidden="true">›</span>
                </button>
              ))}
            </div>
          ))}

          <p className="hb-note" style={{ marginTop: 'var(--hb-s5)' }}>
            {t('文件正文仍在各自的签署与出具页面，这里只做统一索引。')}
          </p>
        </div>
      </div>
    </div>
  );
}
