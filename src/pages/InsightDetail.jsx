import { useState } from 'react';
import { ArrowLeft, Paperclip } from 'lucide-react';
import {
  contentText, currentUser, sendResearchEmail, researchDeliveryConfig, getResearchFile,
} from '../mock/data';
import { getInsight } from '../mock/insights';
import { sectorSlug } from '../lib/sectors';
import { useLang } from '../i18n';
import { HbButton, HbSheet } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 观点详情（2026-12-05）
//
// 只做三件事：讲清楚一个判断、给出依据、回到相关的赛道。
// 不写目标价、不评排名、不出现「建议买入」；正文由投研撰写，页脚统一合规声明。
//
// 2026-12-14（研报交付收敛）：研报 PDF 一律以邮件附件发送，不再生成阅读链接。
// 文件由投研部门提供，后台「研报管理」上传后这里才能发送；正文与文件内容都不由本页维护。

export default function InsightDetail({ id, navigate, goBack, isLoggedIn = false }) {
  const { t, lang } = useLang();
  const note = getInsight(id);
  const [mailOpen, setMailOpen] = useState(false);
  const [email, setEmail] = useState(() => (isLoggedIn ? currentUser?.email || '' : ''));
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);

  if (!note) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#insights')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('观点')}
              </h1>
            </div>
          </div>
          <p className="hb-meta-line">{t('没有找到这篇内容。')}</p>
          <HbButton variant="outline" onClick={() => navigate('#insights')}>{t('返回研究')}</HbButton>
        </div>
      </div>
    );
  }

  const title = contentText(note.title, lang);
  const file = getResearchFile(id);
  const sizeMb = Number(file?.sizeMb) || 0;
  const openMail = () => { setMailOpen(true); setSent(null); setError(''); };

  const send = () => {
    const res = sendResearchEmail({ insightId: id, title, email });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError('');
    setSent(res.delivery);
  };

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#insights')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('观点')}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{note.date}</span>
          </div>
        </div>

        <div className="hb-body">
          <article>
            <p className="hb-eyebrow hb-eyebrow--gold">
              {note.sectors.map((s) => t(s)).join(' · ')}
            </p>
            <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', lineHeight: 1.3 }}>
              {title}
            </h1>
            <p className="hb-ins-lede">{contentText(note.summary, lang)}</p>

            {note.body.map((sec, i) => (
              <section key={i}>
                <h2 className="hb-ins-h">{contentText(sec.h, lang)}</h2>
                <p className="hb-ins-p">{contentText(sec.p, lang)}</p>
              </section>
            ))}

            <div className="hb-ins-src">
              <b>{t('资料来源')}</b>
              {note.sources.map((s, i) => (
                <span key={i}>{contentText(s, lang)}</span>
              ))}
              <p>{t('本文只陈述公开资料与判断依据，不构成投资建议，也不代表任何产品的要约或招揽。')}</p>
            </div>
          </article>

          <div className="hb-sec">
            <div className="hb-sec-h">{t('获取报告')}</div>
            <HbButton block onClick={openMail}>{t('发送到邮箱')}</HbButton>
            <p className="hb-report-fact">
              {file ? `PDF · ${sizeMb} MB` : t('文件待上传')}
            </p>
          </div>

          {note.sectors?.length ? (
            <div className="hb-sec">
              <div className="hb-sec-h">{t('相关赛道')}</div>
              <div className="hb-chipwrap">
                {note.sectors.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="hb-docs-chip"
                    onClick={() => navigate(`#sector/${sectorSlug(s)}`)}
                  >
                    {t(s)} ›
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <HbSheet open={mailOpen} title={t('发送到邮箱')} onClose={() => setMailOpen(false)}>
        {sent ? (
          <div className="hb-mailpreview">
            <div className="hb-mailpreview-row"><span>{t('收件人')}</span><b>{sent.email}</b></div>
            <div className="hb-mailpreview-row"><span>{t('发件人')}</span><b>{researchDeliveryConfig.sender}</b></div>
            <div className="hb-mailpreview-row"><span>{t('主题')}</span><b>{title}</b></div>
            <div className="hb-mailpreview-body">{t('附件为本篇报告的 PDF。')}</div>
            <div className="hb-mailpreview-file">
              <Paperclip size={15} aria-hidden="true" />
              <span>{sent.fileName || `${title}.pdf`}</span>
              <em>{sent.pdfSizeMb} MB</em>
            </div>
            <HbButton block onClick={() => setMailOpen(false)}>{t('完成')}</HbButton>
          </div>
        ) : (
          <div className="hb-mailform">
            <label className="hb-mailform-label">{t('收件邮箱')}</label>
            <input
              className="hb-mailform-input"
              type="email"
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(''); }}
              placeholder="name@example.com"
              autoComplete="email"
            />
            <div className="hb-mailform-file">
              <Paperclip size={15} aria-hidden="true" />
              <span>{t('PDF 附件')}</span>
              <em>{file ? `${sizeMb} MB` : t('文件待上传')}</em>
            </div>
            {error ? <p className="hb-mailform-error">{t(error)}</p> : null}
            <HbButton block onClick={send} disabled={!file}>{t('发送')}</HbButton>
          </div>
        )}
      </HbSheet>
    </div>
  );
}
