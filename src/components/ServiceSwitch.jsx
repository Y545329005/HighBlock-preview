// 服务切换（2026-12-02）：探索页左上 chip（原品牌眉标位）+ 目录 + 确认页。
// 探索页与资产页共用同一入口：资产页的「数字资产」格不再直跳 #crypto，
// 改为打开同一份目录——同一个服务只能有一道门、一份同意记录。

import { ChevronDown, ChevronRight } from 'lucide-react';
import '../ui/tokens.css';
import '../ui/kit.css';
import { HbPill, HbSheet } from '../ui/components';
import { useLang } from '../i18n';
import { hasAgreedDigitalAssets } from '../mock/data';
import { providerName } from '../mock/services';
import {
  closeServiceGate, closeServiceSwitch, openServiceGate, openServiceSwitch, useServiceSwitch,
} from '../shell/serviceSwitch';
import ServiceGate from './ServiceGate';

/** 当前服务 chip：替代原「HIGHBLOCK / DISCOVER」品牌行。
    这一格显示「我现在在哪」，不写品牌，也不写「服務」（标题已经说了切換服務）。 */
export function ServiceChip() {
  const { t } = useLang();
  return (
    <button
      type="button"
      className="hb-svcchip"
      onClick={openServiceSwitch}
      aria-label={t('切换服务')}
    >
      <span>{t('项目与基金')}</span>
      <ChevronDown size={13} aria-hidden="true" />
    </button>
  );
}

export function ServiceSwitchHost({ navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const ui = useServiceSwitch();
  const entity = providerName(lang);
  const fill = (text) => text.replace('{entity}', entity);

  const enterDigitalAssets = () => {
    // 游客（2026-12-02 标注）：目录可以看，切服务要身份——先登录，登录后落在数字资产
    if (!isLoggedIn) {
      closeServiceSwitch();
      navigate(`#login?from=${encodeURIComponent('#crypto')}`);
      return;
    }
    // 已同意且版本未过期：直接进站内页面；否则先过确认页（同层替换，不叠第二个弹层）
    if (hasAgreedDigitalAssets()) {
      closeServiceSwitch();
      navigate('#crypto');
      return;
    }
    openServiceGate();
  };

  return (
    <>
      <HbSheet open={ui.open} title={t('切换服务')} onClose={closeServiceSwitch}>
        <ul className="hb-svclist">
          <li className="hb-svcrow is-current">
            <div className="hb-svcrow-main">
              <div className="hb-svcrow-title">
                <strong>{t('项目与基金')}</strong>
                <HbPill tone="gold">{t('当前')}</HbPill>
              </div>
              <p className="hb-svcrow-scope">{t('SFC 第 1、4、9 类受规管活动')}</p>
            </div>
          </li>
          <li>
            <button type="button" className="hb-svcrow hb-svcrow--action" onClick={enterDigitalAssets}>
              <span className="hb-svcrow-main">
                <span className="hb-svcrow-title">
                  <strong>{t('数字资产')}</strong>
                </span>
                <span className="hb-svcrow-scope">{fill(t('{entity} · 独立主体'))}</span>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </li>
        </ul>
      </HbSheet>

      {ui.gateOpen && (
        <ServiceGate
          onClose={closeServiceGate}
          onAgreed={() => {
            closeServiceGate();
            navigate('#crypto');
          }}
        />
      )}
    </>
  );
}
