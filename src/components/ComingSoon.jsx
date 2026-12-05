import { ArrowLeft } from 'lucide-react';
import { useLang } from '../i18n';
import { FEATURES } from '../mock/features';
import { HbButton } from '../ui/components';
import EnvSwitch from './EnvSwitch';
import '../ui/tokens.css';
import '../ui/kit.css';

// 功能锁态（2026-12-03 · 先建后锁）：可见、可读、不可用。
//
// 为什么不是一张空白页：用户点进来必须知道「这是什么、为什么现在不能用、接下来会怎样」。
// 不写具体开放日期——牌照与法务口径未定，任何日期都是无法验证的承诺。
export default function ComingSoon({ feature, onBack }) {
  const { t } = useLang();
  const meta = FEATURES[feature] || {};

  return (
    <div className="hb-app">
      {/* 数字资产锁态也属于 Web3 环境（2026-12-06）：顶部保留同一枚胶囊，
          点「投资」回进入前那一页；其余功能锁态仍是普通返回条。 */}
      {feature === 'crypto' ? (
        <div className="hb-envhead">
          <EnvSwitch active="web3" onInvest={onBack} onWeb3={() => {}} />
        </div>
      ) : (
        <div className="hb-detailbar hb-detailbar--center">
          <button type="button" className="hb-back" onClick={onBack} aria-label={t('返回')}>
            <ArrowLeft size={20} />
          </button>
          <span className="hb-detailbar-title">{t(meta.title || '即将上线')}</span>
        </div>
      )}
      <div className="hb-page">
        <div className="hb-lockpage">
          <span className="hb-lockpage-badge">{t('即将上线')}</span>
          <h1>{t(meta.title || '')}</h1>
          <p>{t(meta.note || '该功能即将开放，敬请期待。')}</p>
          <p className="hb-small">{t('开放后会通过消息通知提醒您。')}</p>
          <HbButton variant="outline" onClick={onBack}>{t('返回')}</HbButton>
        </div>
      </div>
    </div>
  );
}
