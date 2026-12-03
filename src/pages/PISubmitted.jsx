import { ArrowLeft, CheckCircle, Clock, XCircle, RefreshCcw, Award } from 'lucide-react';
import { useLang } from '../i18n';
import { currentUser } from '../mock/data';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// PI 认证状态页（2026-12-02 迁到新基座）：待审核 / 已认证 / 已拒绝 / 已过期四态。
// 状态由 currentUser.pi.status 动态读取 + expiresAt 派生过期；KYC 通过 ≠ PI，两者独立审核。
export default function PISubmitted({ navigate, goBack }) {
  const { t } = useLang();
  const pi = currentUser.pi || {};
  let status = pi.status || 'pending'; // pending | verified | rejected
  // 过期派生：verified 且 expiresAt 已过 → expired（重认证）
  if (status === 'verified' && pi.expiresAt) {
    const ts = new Date(pi.expiresAt.replace(' ', 'T')).getTime();
    if (!Number.isNaN(ts) && ts < Date.now()) status = 'expired';
  }
  const reason = currentUser.kyc_profile?.rejectReason || '';

  const actions = (primary) => (
    <div className="hb-btnrow" style={{ marginTop: 'var(--hb-s5)' }}>
      {primary ? <HbButton block onClick={() => navigate(primary.target)}>{primary.label}</HbButton> : null}
      <HbButton variant="outline" block onClick={() => navigate('profile')}>{t('返回我的')}</HbButton>
    </div>
  );

  const renderState = () => {
    if (status === 'verified') {
      return (
        <>
          <div className="hb-result">
            <span className="hb-result-icon is-ok"><CheckCircle size={30} /></span>
            <h2 className="hb-result-title">{t('PI 认证已通过')}</h2>
            <p className="hb-result-desc">{t('您已获得专业投资者资格，可使用平台的项目资讯与咨询服务。')}</p>
          </div>
          {pi.expiresAt ? (
            <div className="hb-reason">
              <span>{t('认证有效期至')}</span>
              <strong>{pi.expiresAt}</strong>
            </div>
          ) : null}
          {actions({ label: t('去看项目'), target: 'projects' })}
        </>
      );
    }

    if (status === 'rejected') {
      return (
        <>
          <div className="hb-result">
            <span className="hb-result-icon is-bad"><XCircle size={30} /></span>
            <h2 className="hb-result-title">{t('PI 认证未通过')}</h2>
            <p className="hb-result-desc">{t('很抱歉，您的专业投资者资格申请未通过审核。请根据以下原因修正后重新提交。')}</p>
          </div>
          <div className="hb-reason">
            <span>{t('未通过原因')}</span>
            <strong>{reason || t('资料不完整')}</strong>
          </div>
          {actions({ label: t('重新提交认证'), target: 'kyc-pi' })}
        </>
      );
    }

    if (status === 'expired') {
      return (
        <>
          <div className="hb-result">
            <span className="hb-result-icon is-warn"><RefreshCcw size={30} /></span>
            <h2 className="hb-result-title">{t('PI 认证已过期')}</h2>
            <p className="hb-result-desc">{t('您的专业投资者资格已到期，需重新提交认证资料以恢复参与资格。')}</p>
          </div>
          {actions({ label: t('重新认证'), target: 'kyc-pi' })}
        </>
      );
    }

    // 默认：pending 待审核
    return (
      <>
        <div className="hb-result">
          <span className="hb-result-icon"><Award size={30} /></span>
          <h2 className="hb-result-title">{t('PI 认证审核中')}</h2>
          <p className="hb-result-desc">{t('您的专业投资者认证申请已成功提交，我们将在 1-3 个工作日内完成审核。')}</p>
        </div>

        <div className="hb-note">
          <Clock size={14} aria-hidden="true" />
          <div className="hb-note-body">
            <strong>{t('审核内容')}</strong>
            <span>{t('平台将核验您的资产证明或持牌资质，确认符合香港证监会专业投资者标准。')}</span>
            <span>{t('审核结果将通过站内通知及邮件发送，请注意查收。')}</span>
          </div>
        </div>

        {actions(null)}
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
                {t('专业投资者认证')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">{renderState()}</div>
      </div>
    </div>
  );
}
