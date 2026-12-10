import { useState } from 'react';
import { ArrowLeft, ExternalLink, Mail, Paperclip } from 'lucide-react';
import {
  contentText, currentUser, sendResearchEmail, researchDeliveryConfig, researchDeliveryOf,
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
// 2026-12-10（P4）加「发送到邮箱」：
//   · 附件上限以内附 PDF，PDF 内嵌收件人水印；
//   · 超过上限改发阅读链接（7 天有效），页面带同一枚水印——大文件不进 App 也不进附件。
//   水印 = 收件邮箱 + 发送日期，截图外流时能追到人。

const WATERMARK_ROWS = 36;

function Watermark({ text }) {
  if (!text) return null;
  return (
    <div className="hb-watermark" aria-hidden="true">
      {Array.from({ length: WATERMARK_ROWS }).map((_, i) => (
        <span key={i}>{text}</span>
      ))}
    </div>
  );
}

export default function InsightDetail({ id, navigate, goBack, link = false, token = '', isLoggedIn = false }) {
  const { t, lang } = useLang();
  const note = getInsight(id);
  const [mailOpen, setMailOpen] = useState(false);
  const [email, setEmail] = useState(() => (isLoggedIn ? currentUser?.email || '' : ''));
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);

  const delivery = link ? researchDeliveryOf(token) : null;
  const watermarkText = delivery ? `${delivery.email} · ${String(delivery.createdAt).slice(0, 10)}` : '';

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
  const sizeMb = Number(note.pdfSizeMb) || 3;
  const willLink = sizeMb > researchDeliveryConfig.attachMaxMb;

  const send = () => {
    const res = sendResearchEmail({ insightId: id, title, pdfSizeMb: sizeMb, email });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError('');
    setSent(res.delivery);
  };

  return (
    <div className="hb-app">
      {link ? <Watermark text={watermarkText || t('HighBlock 投研 · 请勿外传')} /> : null}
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
          {link ? (
            <div className="hb-linkbanner">
              {t('这是邮件阅读链接，页面含水印，请勿转发；链接 7 天有效。')}
            </div>
          ) : null}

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
            <button type="button" className="hb-report-mail" onClick={() => { setMailOpen(true); setSent(null); setError(''); }}>
              <Mail size={16} aria-hidden="true" />
              <span>{t('发送到邮箱')}</span>
              <em>{willLink ? t('阅读链接') : `PDF · ${sizeMb} MB`}</em>
            </button>
            <p className="hb-small hb-report-note">
              {t('发送的 PDF 与阅读页都带收件人水印；超过 {n} MB 改为 7 天有效的阅读链接。').replace('{n}', String(researchDeliveryConfig.attachMaxMb))}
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
            <div className="hb-mailpreview-body">
              {sent.mode === 'pdf'
                ? t('附件为本篇报告的 PDF，已内嵌收件人水印，请勿转发。')
                : t('本篇报告文件较大，已改为阅读链接（7 天有效），打开后页面带水印。')}
            </div>
            {sent.mode === 'pdf' ? (
              <div className="hb-mailpreview-file">
                <Paperclip size={15} aria-hidden="true" />
                <span>{`${title}.pdf`}</span>
                <em>{sent.pdfSizeMb} MB</em>
              </div>
            ) : (
              <div className="hb-mailpreview-file is-link">
                <ExternalLink size={15} aria-hidden="true" />
                <span>{t('打开阅读链接')}</span>
                <em>{t('有效至')} {sent.expiresAt}</em>
                <button
                  type="button"
                  className="hb-textact"
                  onClick={() => navigate(`#insight/${id}/link/${sent.token}`)}
                >
                  {t('打开')}<span aria-hidden="true">›</span>
                </button>
              </div>
            )}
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
              {willLink ? <ExternalLink size={15} aria-hidden="true" /> : <Paperclip size={15} aria-hidden="true" />}
              <span>{willLink ? t('阅读链接（文件较大）') : t('PDF 附件')}</span>
              <em>{sizeMb} MB</em>
            </div>
            <p className="hb-small">
              {t('水印为收件邮箱与发送日期；发送后可在此预览邮件内容。')}
            </p>
            {error ? <p className="hb-mailform-error">{t(error)}</p> : null}
            <HbButton block onClick={send}>{t('发送')}</HbButton>
          </div>
        )}
      </HbSheet>
    </div>
  );
}
