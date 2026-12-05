import { useState } from 'react';
import { Phone, Mail, MessageCircle, Headphones, X } from 'lucide-react';
import { currentUser } from '../mock/data';
import { useLang } from '../i18n';
import { HbRow } from '../ui/components';

function AccountManagerCard({ onEscalate }) {
  const { t } = useLang();
  const am = currentUser.accountManager;
  if (!am) return null;

  return (
    <div className="account-manager-card">
      <div className="account-manager-head">
        <div className="account-manager-avatar">{t(am.name)[0]}</div>
        <div className="account-manager-info">
          <strong>{t(am.name)}</strong>
          <span className="text-muted text-sm">{t(am.role)} · {t('全程为您服务')}</span>
        </div>
      </div>
      <div className="account-manager-contacts">
        <a className="account-manager-contact" href={`tel:${am.phone.replace(/\s/g, '')}`}>
          <Phone size={15} />
          <span>{am.phone}</span>
        </a>
        <a className="account-manager-contact" href={`mailto:${am.email}`}>
          <Mail size={15} />
          <span>{am.email}</span>
        </a>
        <div className="account-manager-contact">
          <MessageCircle size={15} />
          <span>{am.imType} {am.im}</span>
        </div>
      </div>
      <button className="account-manager-escalate" onClick={onEscalate}>
        <Headphones size={14} />
        {t('对接人未响应？转在线客服')}
      </button>
    </div>
  );
}

export default function AccountManager({ onEscalate, compact, onOpen }) {
  const { t } = useLang();
  const [showSheet, setShowSheet] = useState(false);
  const am = currentUser.accountManager;
  if (!am) return null;

  // 我的页：单行入口（2026-12-02 标注「单行并入列表，不显示具体名称」）。
  // 客户经理是谁只在弹层里给——列表这一行只回答「这里能联系到人」。
  // 2026-12-05：传 onOpen 时改为进「我的顾问」整页（含预约），弹层保留给未传的调用方。
  if (compact) {
    return (
      <>
        <HbRow
          icon={<Headphones size={16} aria-hidden="true" />}
          label={t('客户经理')}
          chevron
          onClick={() => (onOpen ? onOpen() : setShowSheet(true))}
          ariaLabel={t('客户经理')}
        />
        {showSheet && (
          <>
            <div className="sheet-mask" onClick={() => setShowSheet(false)} />
            <div className="sheet">
              <div className="sheet-header">
                <h3>{t('您的专属客户经理')}</h3>
                <button className="btn-icon" onClick={() => setShowSheet(false)}><X size={18} /></button>
              </div>
              <p className="text-muted text-sm sheet-sub">{t('关于投资事宜的任何疑问，可直接联系您的客户经理')}</p>
              <AccountManagerCard onEscalate={onEscalate} />
            </div>
          </>
        )}
      </>
    );
  }

  return <AccountManagerCard onEscalate={onEscalate} />;
}
