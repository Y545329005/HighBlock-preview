// 数字资产账户开通（2026-12-04 由「服务确认」改名）：进入数字资产账户前的闸门。
// 数字资产是资产域里的托管账户，不是与「探索」平级的服务——所以动作是「开通账户」，
// 不是「切换服务」。提供方、保管关系与文件仍在同一页确认。
// 未定事项（用户对手方、托管方牌照与可用词、对账单出具方）不进界面：
// 只写已确认的事实（提供方名称 + 独立主体表述），待确认项记录在项目决策清单里。
// 文件同理——只有拿到正文（agreementId 存在）的才列入同意句，不以「待定稿」占位。
// 只留对客做决定必需的三类事实：谁保管、什么不可逆、不受哪些保障。
// 风险条目按托管口径写——客户不持有私钥、控制方式是授权批准（自托管文案不能照搬）。
// 复用 terms-gate 的合规语义：遮罩点击不关闭、无 Esc 关闭、勾选前 CTA 禁用。

import { useState } from 'react';
import '../ui/tokens.css';
import '../ui/kit.css';
import { useLang } from '../i18n';
import { agreeDigitalAssets, cryptoModuleEnabled, hasAgreedDigitalAssets } from '../mock/data';
import { digitalAssetTerms, providerName } from '../mock/services';
import AgreeCheckbox from './AgreeCheckbox';
import AgreementModal from './AgreementModal';
import EnvSwitch from './EnvSwitch';

// 文件名称按 id 取词典：这里必须是字面量 t(…) 调用，变量型 t(doc.name) 是 check:copy 的盲区
function docName(id, t) {
  if (id === 'digital-asset-service') return t('数字资产服务协议');
  if (id === 'privacy-policy') return t('隐私政策');
  if (id === 'digital-asset-risk') return t('数字资产风险提示');
  return id;
}

export default function ServiceGate({ onClose, onAgreed }) {
  const { t, lang } = useLang();
  const [agreed, setAgreed] = useState(false);
  const [viewingDoc, setViewingDoc] = useState(null);
  const entity = providerName(lang);
  const fill = (text) => text.replace('{entity}', entity);
  // 三份文件名照列（2026-12-06）：同意对象必须完整，原型是示意用的。
  // 有正文（agreementId）的渲染成可点链接；没有正文的只显示普通文字——
  // 不挂「待法务定稿」这类内部进度标签，也不做成点了没反应的可点样式。
  // 并列文件之间的顿号/逗号属于排版标点，不单独进词典；书名称号只用于中文
  const sep = lang === 'en' ? ', ' : '、';
  const wrapDoc = (name) => (lang === 'en' ? name : `《${name}》`);

  const confirm = () => {
    if (!agreed) return;
    agreeDigitalAssets();
    if (onAgreed) onAgreed();
  };

  return (
    <>
      <div className="hb-svcgate-mask hb-gate" role="dialog" aria-modal="true" aria-label={t('开通数字资产账户')}>
        <div className="hb-svcgate">
          {/* 开通确认也属于 Web3 环境：顶部保留同一枚环境胶囊（2026-12-06），
              点「投资」等同关闭并回进入前那一页；× 仍保留为明确的取消。 */}
          <div className="hb-svcgate-env">
            <EnvSwitch active="web3" onInvest={onClose} onWeb3={() => {}} />
          </div>
          <div className="hb-svcgate-head">
            <h2>{t('开通数字资产账户')}</h2>
            <button type="button" className="hb-svcgate-close" onClick={onClose} aria-label={t('关闭')}>×</button>
          </div>

          <div className="hb-svcgate-body">
            <p className="hb-svcgate-intro">
              {fill(t('数字资产服务由 {entity} 提供，与 HighBlock Securities Limited 的持牌服务相互独立。'))}
            </p>

            <ul className="hb-svcgate-risks">
              <li>{fill(t('您的资产由 {entity} 保管：私钥不在您手上，不可导出或转移；任何操作均须经授权批准，并备存操作记录，单一人员无法动用资产。'))}</li>
              <li>{t('提现一经广播即不可撤回；地址填错可能导致资产永久损失。')}</li>
              <li>{t('本服务不属于 SFC 第 1、4、9 类受规管活动，不适用投资者赔偿基金及存款保障计划。')}</li>
            </ul>

            <div className="hb-svcgate-agree">
              <AgreeCheckbox
                checked={agreed}
                onToggle={() => setAgreed(!agreed)}
                className="hb-svcgate-box"
                label={t('我已阅读、理解并同意上述内容')}
              />
              {/* 文件链接直接写在同意句里（HashKey 的做法）：勾选对象与文件是同一句，
                  不再单列一个「相关文件」小节。点链接不触发勾选。 */}
              <div className="hb-svcgate-agreetext" onClick={() => setAgreed(!agreed)}>
                {t('我已阅读、理解并同意上述内容及以下文件：')}
                {digitalAssetTerms.docs.map((d, i) => (
                  <span key={d.id}>
                    {i > 0 && sep}
                    {d.agreementId ? (
                      <button
                        type="button"
                        className="hb-svcgate-doclink"
                        onClick={(e) => { e.stopPropagation(); setViewingDoc(d.agreementId); }}
                      >
                        {wrapDoc(docName(d.id, t))}
                      </button>
                    ) : (
                      <span>{wrapDoc(docName(d.id, t))}</span>
                    )}
                  </span>
                ))}
                {lang === 'en' ? '.' : '。'}
              </div>
            </div>
          </div>

          <div className="hb-svcgate-foot">
            <button
              type="button"
              className="hb-btn hb-btn--action"
              disabled={!agreed}
              onClick={confirm}
            >
              {t('确认并进入')}
            </button>
          </div>
        </div>
        {/* 协议弹窗挂在确认页的层叠上下文里（它的 z 150 低于闸门 190），
            放在外面会被闸门压住、点不开也关不掉。 */}
        {viewingDoc && <AgreementModal agreementId={viewingDoc} onClose={() => setViewingDoc(null)} />}
      </div>
    </>
  );
}

// 路由兜底（2026-12-02）：深链 / 历史返回 / 演示重置后直入 #crypto* 也必须先过闸门，
// 否则「入口有确认、直链没有」＝确认页只是摆设。
export function DigitalAssetBoundary({ children, onClose }) {
  const [, force] = useState(0);
  if (!cryptoModuleEnabled || hasAgreedDigitalAssets()) return children;
  return <ServiceGate onAgreed={() => force((n) => n + 1)} onClose={onClose} />;
}
