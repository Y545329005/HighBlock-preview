import { ArrowLeft, CheckCircle, Clock, ShieldCheck, XCircle, RefreshCcw } from 'lucide-react';
import { useLang } from '../i18n';
import { currentUser, KYC_STATUS } from '../mock/data';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// KYC 提交后的状态页（2026-12-02 迁到新基座）
// 三态 + 补件态，状态由 currentUser.kyc_status 动态读取：后台审核后重访即最新。
// 首期无出入金：开户进度里的「首卡转账验证」与首卡信息一并撤下——认证只讲身份，
// 不再暗示「开户还要转账」；对应第 4 步页面保留但路由已摘（二期回归）。
export default function KYCSubmitted({ navigate, goBack }) {
  const { t } = useLang();
  const status = currentUser.kyc_status;
  const pi = currentUser.pi || {};
  const piExpired = !!(pi.expiresAt && new Date(pi.expiresAt.replace(' ', 'T')).getTime() < Date.now());
  const piReady = pi.status === 'verified' && !piExpired;
  const piPending = pi.status === 'pending';

  const actions = (primary) => (
    <div className="hb-btnrow" style={{ marginTop: 'var(--hb-s5)' }}>
      {primary ? (
        <HbButton block onClick={() => navigate(primary.target)}>{primary.label}</HbButton>
      ) : null}
      <HbButton variant="outline" block onClick={() => navigate('profile')}>{t('返回我的')}</HbButton>
    </div>
  );

  const reasonBlock = (label, reason) => (
    <div className="hb-reason">
      <span>{label}</span>
      <strong>{reason}</strong>
    </div>
  );

  const renderState = () => {
    if (status === KYC_STATUS.APPROVED) {
      // 按 PI 独立状态分支：未做/被拒 → 申报入口；审核中 → 查进度；已通过 → 去看项目
      const primary = piReady
        ? { label: t('查看项目'), target: 'projects' }
        : piPending
          ? { label: t('查看 PI 审核进度'), target: 'pi-submitted' }
          : { label: t('去 PI 认证'), target: 'kyc-pi' };
      return (
        <>
          <div className="hb-result">
            <span className="hb-result-icon is-ok"><CheckCircle size={30} /></span>
            <h2 className="hb-result-title">{t('认证已通过')}</h2>
            <p className="hb-result-desc">{t('实名认证已通过，可进行专业投资者认证。')}</p>
          </div>
          {actions(primary)}
        </>
      );
    }

    if (status === KYC_STATUS.REJECTED) {
      const reason = currentUser.kyc_profile?.rejectReason || t('资料不完整');
      return (
        <>
          <div className="hb-result">
            <span className="hb-result-icon is-bad"><XCircle size={30} /></span>
            <h2 className="hb-result-title">{t('认证未通过')}</h2>
            <p className="hb-result-desc">{t('很抱歉，您的实名认证资料未通过审核。请根据以下原因修正后重新提交。')}</p>
          </div>
          {reasonBlock(t('未通过原因'), reason)}
          {actions({ label: t('重新提交认证'), target: 'kyc-start' })}
        </>
      );
    }

    if (status === KYC_STATUS.REQUIRES_ACTION) {
      // 补件态：后台退回后显示补件原因，重提走 KYCStart（材料可补充后提交）
      const reason = currentUser.kyc_profile?.rejectReason || t('材料需补充');
      return (
        <>
          <div className="hb-result">
            <span className="hb-result-icon is-warn"><RefreshCcw size={30} /></span>
            <h2 className="hb-result-title">{t('材料需补充')}</h2>
            <p className="hb-result-desc">{t('您的认证资料需要补充以下材料，补充完整后请重新提交。')}</p>
          </div>
          {reasonBlock(t('补件原因'), reason)}
          {actions({ label: t('补充材料并重新提交'), target: 'kyc-start' })}
        </>
      );
    }

    // 默认：PENDING_REVIEW 等待审核（PI 提交与 KYC 审核解耦，可并行）
    const primary = piPending
      ? { label: t('查看 PI 审核进度'), target: 'pi-submitted' }
      : (pi.status === 'none' || pi.status === 'rejected')
        ? { label: t('去 PI 认证'), target: 'kyc-pi' }
        : null;
    return (
      <>
        <div className="hb-result">
          <span className="hb-result-icon"><Clock size={30} /></span>
          <h2 className="hb-result-title">{t('认证资料已提交')}</h2>
          <p className="hb-result-desc">
            {t('您的实名认证资料已成功提交，我们将在 1-3 个工作日内完成审核。')}
            {t('通过后即可使用资金与认购功能。')}
          </p>
        </div>

        <div className="hb-note">
          <ShieldCheck size={14} aria-hidden="true" />
          <div className="hb-note-body">
            {/* 用户从受保护页面被门控送来时容易以为要重填；这里澄清「已提交、无需重复」 */}
            <strong>{t('实名认证审核中，无需重复提交。')}</strong>
            <span>{t('审核期间即可同步提交 PI 认证资料，两项审核并行推进。')}</span>
            <span>{t('审核结果将通过站内通知及邮件发送，请注意查收。')}</span>
          </div>
        </div>

        <div className="hb-note">
          <ShieldCheck size={14} aria-hidden="true" />
          <div className="hb-note-body">
            <strong>{t('审核内容')}</strong>
            <span>{t('平台将核验您的身份证件与地址证明的真实性，确认身份信息真实有效。资料加密保存，仅用于本次认证审核。')}</span>
          </div>
        </div>

        {actions(primary)}
      </>
    );
  };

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
                {t('认证状态')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          {renderState()}
          <p className="hb-meta-line" style={{ marginTop: 'var(--hb-s6)', textAlign: 'center' }}>
            {t('审核期间如有疑问，可联系您的专属客户经理')}
          </p>
        </div>
      </div>
    </div>
  );
}
