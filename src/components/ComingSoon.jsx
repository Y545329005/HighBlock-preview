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
//
// 2026-12-06：已建好的功能改成「磨砂透出」——真页面垫在遮罩下，锁态文案浮在卡片里。
// 空白页只能证明「没有」，真页面才能证明「有、但还不能用」；页面改版遮罩自动跟随，
// 不需要为每个功能维护预览图。三条不变量：
//   1. 下层 inert + pointer-events:none，看得见、读屏读不到、点不到；
//   2. 遮罩不可点关、无 Esc、无关闭键——它是「还没开」，不是付费墙；
//   3. 金额必须不可辨（blur 7px + 深蓝遮罩；29px 的总额也要糊掉），不能被读成「托管已在运行」。
// 没有实体页的功能（路演回放等）继续走原来的纯文字锁页，不为统一硬造空壳。
export default function ComingSoon({ feature, onBack, preview, onPreview }) {
  const { t } = useLang();
  const meta = FEATURES[feature] || {};

  const content = (withKicker, flat = true) => (
    <div className={`hb-lockpage${flat ? ' hb-lockpage--flat' : ''}`}>
      {withKicker && <span className="hb-lockpanel-kicker">{t('功能页面预览')}</span>}
      <span className="hb-lockpage-badge">{t('即将上线')}</span>
      <h1 id="hb-lock-title">{t(meta.title || '')}</h1>
      <p>{t(meta.note || '该功能即将开放，敬请期待。')}</p>
      <p className="hb-small">{t('开放后会通过消息通知提醒您。')}</p>
      {onPreview ? (
        <HbButton block variant="outline" onClick={onPreview}>{t('查看功能预览')}</HbButton>
      ) : null}
      <HbButton block variant="outline" onClick={onBack}>{t('返回')}</HbButton>
    </div>
  );

  if (preview) {
    return (
      <div className="hb-app hb-lockglass">
        <div className="hb-lockglass-page" aria-hidden="true" inert>{preview}</div>
        <div className="hb-lockglass-scrim" aria-hidden="true" />
        <div className="hb-lockglass-panel">
          <div className="hb-lockpanel" role="main" aria-labelledby="hb-lock-title">
            {content(true)}
          </div>
        </div>
      </div>
    );
  }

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
        {content(false, false)}
      </div>
    </div>
  );
}
