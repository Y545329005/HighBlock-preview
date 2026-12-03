import { useState } from 'react';
import { ArrowLeft, ChevronDown, LifeBuoy } from 'lucide-react';
import { useLang } from '../i18n';
import '../ui/tokens.css';
import { HELP_SECTIONS } from '../mock/helpContent';
import '../ui/kit.css';

// 帮助中心（2026-12-03）
// 原来只有在线客服：一句话能答的问题也要排队等人。这里放高频、可自助的答案；
// 答不了的仍走「在线客服」，页尾给出口。

export default function HelpCenter({ goBack, navigate }) {
  const { t } = useLang();
  const [open, setOpen] = useState('kyc-0');

  return (
    <div className="hb-app">
      <div className="hb-detailbar hb-detailbar--center">
        <button type="button" className="hb-back" onClick={() => goBack('#profile')} aria-label={t('返回')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('帮助中心')}</span>
      </div>

      <div className="hb-page">
        <div className="help-intro">
          <span className="help-intro-icon" aria-hidden="true"><LifeBuoy size={22} /></span>
          <h1>{t('常见问题')}</h1>
          <p>{t('先看这里；没有答案时，在线客服仍可为您转接人工。')}</p>
        </div>

        {HELP_SECTIONS.map((sec) => (
          <section className="help-section" key={sec.key}>
            <h2>{t(sec.title)}</h2>
            <div className="help-list">
              {sec.items.map((item, i) => {
                const id = `${sec.key}-${i}`;
                const on = open === id;
                return (
                  <div className={`help-item${on ? ' is-open' : ''}`} key={id}>
                    <button
                      type="button"
                      className="help-q"
                      aria-expanded={on}
                      onClick={() => setOpen(on ? null : id)}
                    >
                      <span>{t(item.q)}</span>
                      <ChevronDown size={16} aria-hidden="true" />
                    </button>
                    {on ? <p className="help-a">{t(item.a)}</p> : null}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        <button type="button" className="help-contact" onClick={() => navigate('#support')}>
          {t('仍需要帮助？联系在线客服')}
        </button>
      </div>
    </div>
  );
}
