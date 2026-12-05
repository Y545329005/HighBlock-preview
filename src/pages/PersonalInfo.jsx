// 个人资料（2026-12-04 晚）：「我的」里身份事实与资格状态的明细页。
//
// 为什么单独一页：姓名 / 电邮是只读事实，KYC / PI / 风险测评是三道资格闸门，
// 都回答「我是谁、我能不能买」。原先它们在「我的」占三行、姓名电邮躲在设定页，
// 同一类信息被切成两半。现在收在一页，「我的」只留一行入口 + 状态摘要。
//
// 遮码纪律：这页显示完整邮箱；「我的」页仍显示打码值（截图不外泄）。

import { ArrowLeft, User, Mail, Shield, BadgeCheck, Gauge, FileCheck } from 'lucide-react';
import { currentUser, getRiskAssessment, getTaxProfile } from '../mock/data';
import { kycMetaOf, piMetaOf, piStateOf, piExpiryOf } from '../lib/accountStatus';
import { useLang } from '../i18n';
import { HbList, HbRow } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/bridge.css';

export default function PersonalInfo({ navigate, goBack }) {
  const { t } = useLang();
  const kyc = kycMetaOf(currentUser);
  const piState = piStateOf(currentUser);
  const pi = piMetaOf(currentUser);
  const piExpiry = piExpiryOf(currentUser, piState);
  const risk = getRiskAssessment(currentUser.id);
  const tax = getTaxProfile(currentUser.id);

  const stateNode = (meta) => (
    <span className="hb-listrow-state" data-tone={meta.tone !== 'muted' ? meta.tone : undefined}>
      {t(meta.label)}
    </span>
  );

  const rows = [
    {
      key: 'name',
      icon: User,
      label: t('姓名'),
      value: t(currentUser.name),
    },
    {
      key: 'email',
      icon: Mail,
      label: t('邮箱'),
      value: currentUser.email,
    },
    {
      key: 'kyc',
      icon: Shield,
      label: t('身份认证'),
      value: stateNode(kyc),
      hash: kyc.target,
    },
    {
      key: 'pi',
      icon: BadgeCheck,
      label: t('专业投资者认证'),
      sub: piExpiry ? `${t('有效期至')} ${piExpiry}` : undefined,
      value: stateNode(pi),
      hash: pi.target,
    },
    {
      key: 'risk',
      icon: Gauge,
      label: t('风险测评'),
      value: (
        <span className="hb-listrow-state" data-tone={risk ? 'gold' : undefined}>
          {risk ? t(risk.label) : t('未测评')}
        </span>
      ),
      hash: '#risk-assessment',
    },
    // 税务状态（2026-12-05）：从「账户与设置」并入本页。PI 通过后才出现——
    // 这是开户后的税务事实，不是资格闸门；非 PI 阶段没有可展示的资料。
    ...(piState === 'verified' ? [{
      key: 'tax',
      icon: FileCheck,
      label: t('税务状态'),
      value: tax ? t(tax.residency) : undefined,
      hash: '#tax',
    }] : []),
  ];

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#profile')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('个人信息')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <HbList plain>
            {rows.map(({ key, icon: Icon, label, sub, value, hash }) => (
              <HbRow
                key={key}
                icon={<Icon size={16} aria-hidden="true" />}
                label={label}
                sub={sub}
                value={value}
                chevron={Boolean(hash)}
                onClick={hash ? () => navigate(hash) : undefined}
                ariaLabel={label}
              />
            ))}
          </HbList>
        </div>
      </div>
    </div>
  );
}
