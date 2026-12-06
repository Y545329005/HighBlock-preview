import { ArrowLeft } from 'lucide-react';
import {
  currentUser,
  getPiStatusForUser,
  PI_STATUS,
  KYC_STATUS,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton, HbFacts, HbNote } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 专业投资者服务（2026-12-06）
//
// 公开层唯一的产品入口。RO 口径：未确认 PI 不展示 PI 内容——所以这页不出现
// 任何基金名称、净值、费率、SPV 结构或项目条款，只回答三件事：
// 谁能看 / 看之前要做什么 / 已经持有的人怎么办。
//
// 游客与 KYC 未过用户也能进（PUBLIC_PATHS）；CTA 按身份分桶，不把线索挡在门外。

export default function PiServices({ navigate, goBack, isLoggedIn = false }) {
  const { t } = useLang();
  const pi = isLoggedIn ? getPiStatusForUser(currentUser.id) : null;
  const kyc = isLoggedIn ? currentUser.kyc_status : null;

  let cta = { label: '登录并开始认证', target: `#login?from=${encodeURIComponent('#pi-services')}` };
  if (isLoggedIn) {
    if (kyc !== KYC_STATUS.APPROVED) {
      const submitted = [KYC_STATUS.PENDING_REVIEW, KYC_STATUS.REJECTED, KYC_STATUS.REQUIRES_ACTION].includes(kyc);
      cta = { label: '继续身份认证', target: submitted ? '#kyc-submitted' : '#kyc-start' };
    } else if (pi === PI_STATUS.APPROVED) {
      cta = { label: '进入基金', target: '#funds' };
    } else if (pi === PI_STATUS.PENDING_REVIEW) {
      cta = { label: '查看认证进度', target: '#pi-submitted' };
    } else if (pi === PI_STATUS.EXPIRED || pi === PI_STATUS.REJECTED) {
      cta = { label: '重新认证', target: '#kyc-pi' };
    } else {
      cta = { label: '开始 PI 认证', target: '#kyc-pi' };
    }
  }

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-detailbar">
          <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
            <ArrowLeft size={20} />
          </button>
          <span className="hb-detailbar-title">{t('专业投资者服务')}</span>
        </div>

        <div className="hb-body">
          <div className="hb-eyebrow hb-eyebrow--gold">{t('专业投资者专享')}</div>
          <h1 className="hb-display" style={{ margin: '8px 0 12px' }}>
            {t('基金与项目认购仅向已确认的专业投资者开放')}
          </h1>
          <p className="hb-p">
            {t('平台不向未确认身份的访客展示基金名称、净值、认购条款或费率。完成专业投资者认证后，产品列表、申购与资料申请才会出现。')}
          </p>

          <HbFacts
            items={[
              { label: t('服务范围'), value: t('私募与另类投资基金、项目认购条款') },
              { label: t('认证要求'), value: t('专业投资者声明与资产或持牌证明') },
              { label: t('有效期'), value: t('12 个月'), sub: t('到期前续期') },
              { label: t('已持有客户'), value: t('持仓、对账单与赎回不受资格到期影响') },
            ]}
          />

          <HbNote>
            {t('专业投资者资格过期只影响新产品与新认购；已持有产品的持仓、对账单与赎回继续可用。')}
          </HbNote>

          <HbButton block onClick={() => navigate(cta.target)}>
            {t(cta.label)}
          </HbButton>

          <p className="hb-p hb-small" style={{ marginTop: 'var(--hb-s4)' }}>
            {t('平台不通过公开页面募集或销售任何产品；具体条款以认购文件为准。')}
          </p>
        </div>
      </div>
    </div>
  );
}
