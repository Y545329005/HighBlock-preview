import { useState } from 'react';
import { clickable, openExternal } from '../lib';
import { Briefcase, Phone, MessageCircle, ChevronRight, X } from 'lucide-react';
import { businessContact } from '../mock/data';
import { useLang } from '../i18n';

// 商务合作联系入口（对外公开，游客可见）
// 入口形态：banner（登录页 footer / 宽位）/ text（吸顶行窄位）——弹框 sheet 内容统一
// 2026-11-30 测试裁决：邮箱行摘除（email 字段保留仅停渲染）；电话/WhatsApp 由后台展示开关控制
//（showPhone/showWhatsapp，旧快照缺字段时 !== false 兜底照显示）；已登录用户的服务通道由 AccountManager + Support 承担，不展示对外 BD 入口
// open / onOpenChange（2026-12-02）：游客版「我的」用菜单行触发同一个联系 sheet，
// 触发器由页面自己渲染（variant="sheet-only" 只出弹层不出入口）。
// label：入口与弹层标题，默认「洽谈合作」；游客版传「联系客户服务」。
export default function BusinessContact({ setToast, variant = 'banner', isLoggedIn = false, label = '洽谈合作', open, onOpenChange }) {
  const { t } = useLang();
  const [showSheet, setShowSheet] = useState(false);
  const sheetOpen = open === undefined ? showSheet : open;
  const setSheetOpen = (v) => { setShowSheet(v); onOpenChange?.(v); };

  if (!businessContact) return null;
  if (isLoggedIn) return null;

  const copyToClipboard = async (text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setToast?.(label);
    } catch (e) {
      setToast?.(t('复制失败，请长按链接手动复制'));
    }
  };

  return (
    <>
      {variant === 'banner' && (
        <div className="business-contact-banner" {...clickable(() => setSheetOpen(true))}>
          <div className="business-contact-banner-icon">
            <Briefcase size={18} />
          </div>
          <div className="business-contact-banner-info">
            <strong>{t('洽谈合作')}</strong>
            <span className="text-muted text-sm">{t('机构 · 项目 · 服务合作')}</span>
          </div>
          <ChevronRight size={16} className="text-muted" />
        </div>
      )}

      {variant === 'text' && (
        <button
          className="contact-text-btn"
          onClick={() => setSheetOpen(true)}
        >
          {t(label)}
        </button>
      )}

      {sheetOpen && (
        <>
          <div className="sheet-mask" onClick={() => setSheetOpen(false)} />
          <div className="sheet">
            <div className="sheet-header">
              <h3>{t(label)}</h3>
              <button className="btn-icon" onClick={() => setSheetOpen(false)} aria-label="close">
                <X size={18} />
              </button>
            </div>
            <p className="text-muted text-sm sheet-sub">{t(businessContact.intro)}</p>

            <div className="business-contact-card">
              {businessContact.showPhone !== false && (
                <a
                  className="business-contact-row"
                  href={`tel:${businessContact.phone.replace(/\s/g, '')}`}
                  onClick={() => copyToClipboard(businessContact.phone, t('电话号码已复制'))}
                >
                  <div className="business-contact-row-icon"><Phone size={16} /></div>
                  <div className="business-contact-row-info">
                    <span className="text-muted text-sm">{t('商务电话')}</span>
                    <strong>{businessContact.phone}</strong>
                  </div>
                </a>
              )}
              {businessContact.showWhatsapp !== false && (
                <a
                  className="business-contact-row"
                  href={`https://wa.me/${businessContact.whatsapp.replace(/[^0-9]/g, '')}`}
                  onClick={e => { e.preventDefault(); openExternal(`https://wa.me/${businessContact.whatsapp.replace(/[^0-9]/g, '')}`); }}
                >
                  <div className="business-contact-row-icon"><MessageCircle size={16} /></div>
                  <div className="business-contact-row-info">
                    <span className="text-muted text-sm">{t('商务 WhatsApp')}</span>
                    <strong>{businessContact.whatsapp}</strong>
                  </div>
                </a>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}