import { useState } from 'react';
import { ArrowLeft, ShieldCheck, AlertCircle } from 'lucide-react';
import { useLang } from '../i18n';
import { currentUser, submitPiCertification, recordAgreement } from '../mock/data';
import AgreementModal from '../components/AgreementModal';
import { HbButton, HbList, HbRow, HbSheet } from '../ui/components';
import { HbFlowCta, HbUpload } from '../ui/flow';
import '../ui/tokens.css';
import '../ui/kit.css';

// 专业投资者资格声明（2026-12-02 迁到新基座）
// 独立于 KYC 的资格审核：类型二选一（资产达标 / 持牌人士），资产类型上传证明，
// 持牌类型填 SFC NO + 机构名（后台凭公开记录核验）。提交后进入 PI 审核队列。
// 逻辑零改动：validateForm / submitPiCertification / recordAgreement 三份声明留痕。
export default function KYCPI({ navigate, exitFlow }) {
  const { t } = useLang();
  const profile = currentUser.kyc_profile || {};

  const [formData, setFormData] = useState({
    // 默认「资产达标」（2026-09-20 拍板）：首屏激活/未激活对比强化二选一感知，消除空态错误路径；
    // 选错路径在下一步即时暴露（上传区 vs 持牌表单），1 次点击切换；重新提交时回读已有类型
    pi_type: profile.piType || "asset",
    pi_license_no: profile.piLicenseNo || "",
    pi_license_org: profile.piLicenseOrg || "",
    pi_certified: profile.piCertified || false,
  });
  const [piFile, setPiFile] = useState(profile.piProof ? { name: profile.piProof } : null);
  const [errors, setErrors] = useState({});
  const [viewingDoc, setViewingDoc] = useState(null); // PI 条款文档弹窗（2026-09-15）
  // 退出确认（2026-12-06）：PI 表单整页在组件 state 里，提交才落库——
  // 此前 ← 直接返回，填了一半的内容无声丢失。现在与 KYC 同一套出口与文案口径。
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const update = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: null }));
  };

  const handlePiFileUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      // 2026-08-14：FileReader 转 base64 存 dataUrl——后台 PI 审核需真实预览资产证明（对齐 KYC 证件预览）
      const reader = new FileReader();
      reader.onload = () => {
        setPiFile({ name: file.name, size: file.size, dataUrl: reader.result });
        if (errors.pi_file) setErrors(prev => ({ ...prev, pi_file: null }));
      };
      reader.readAsDataURL(file);
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.pi_type) newErrors.pi_type = t("请选择专业投资者资格类型");
    if (formData.pi_type === 'asset' && !piFile) newErrors.pi_file = t("请上传资产证明文件");
    // 2026-09-20：持牌类型凭 SFC 牌照编号走 SFC 公开记录核验，编号与机构名称必填
    // 2026-10-22：RO 整改——全端统一「SFC NO」措辞，不用 CE No.
    if (formData.pi_type === 'professional') {
      if (!formData.pi_license_no.trim()) newErrors.pi_license_no = t("请填写持牌编号（SFC NO）");
      if (!formData.pi_license_org.trim()) newErrors.pi_license_org = t("请填写持牌机构名称");
    }
    if (!formData.pi_certified) newErrors.pi_certified = t("请阅读并同意签署专业投资者声明");
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validateForm()) return;
    // 2026-08-14：独立 PI 审核流——提交进入待审核队列（不再自我声明即生效），后台核验通过才 isPI=true
    const res = submitPiCertification({
      piType: formData.pi_type,
      piProof: piFile,
      piCertified: formData.pi_certified,
      piLicenseNo: formData.pi_type === 'professional' ? formData.pi_license_no.trim() : null,
      piLicenseOrg: formData.pi_type === 'professional' ? formData.pi_license_org.trim() : null,
    });
    // PI 声明签署留痕（2026-09-15 · 对齐公司实践场景④：声明版本 + 时间固化）
    if (res.ok) {
      recordAgreement({ type: 'pi', agreementIds: ['pi-terms', 'privacy-policy', 'pi-declaration'] });
      navigate('pi-submitted');
    }
  };

  const PI_TYPES = [
    { value: 'asset', label: t('资产达标'), desc: t('持有 HK$800 万以上投资组合') },
    { value: 'professional', label: t('专业投资者'), desc: t('持牌人士或注册机构') },
  ];

  return (
    <div className="hb-app">
      <div className="hb-page hb-flow-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => setShowExitConfirm(true)}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('专业投资者资格声明')}
              </h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          <div className="hb-flowhint">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{t('预计完成时间：1-2 分钟')}</span>
          </div>

          <h2 className="hb-group-title">{t('资格类型')}</h2>
          <p className="hb-meta-line" style={{ marginBottom: 'var(--hb-s4)' }}>
            {t('根据香港证监会规定，专业投资者需满足以下条件之一：')}
          </p>
          <div className="hb-pickcards">
            {PI_TYPES.map(opt => (
              <button
                key={opt.value}
                type="button"
                className="hb-pickcard"
                aria-pressed={formData.pi_type === opt.value}
                onClick={() => update('pi_type', opt.value)}
              >
                <strong>{opt.label}</strong>
                <span>{opt.desc}</span>
              </button>
            ))}
          </div>
          {errors.pi_type && <span className="hb-field-error">{errors.pi_type}</span>}

          {formData.pi_type === 'asset' && (
            <div className="hb-field" style={{ marginTop: 'var(--hb-s4)' }}>
              <span>{t('资产证明文件')}</span>
              <HbUpload
                label={t('点击上传资产证明')}
                hint={t('银行月结单或投资组合账单（不超过 10MB）')}
                file={piFile}
                error={errors.pi_file}
                onPick={handlePiFileUpload}
                accept="image/*,.pdf"
              />
            </div>
          )}

          {formData.pi_type === 'professional' && (
            <div style={{ marginTop: 'var(--hb-s4)' }}>
              <label className="hb-field">
                <span>{t('持牌信息')}</span>
                <input
                  type="text"
                  placeholder={t('请输入 SFC NO（如：ABC123）')}
                  value={formData.pi_license_no}
                  onChange={(e) => update('pi_license_no', e.target.value)}
                  aria-invalid={!!errors.pi_license_no}
                />
                {errors.pi_license_no && <span className="hb-field-error">{errors.pi_license_no}</span>}
              </label>
              <label className="hb-field">
                <span>{t('持牌机构名称')}</span>
                <input
                  type="text"
                  placeholder={t('持牌机构名称')}
                  value={formData.pi_license_org}
                  onChange={(e) => update('pi_license_org', e.target.value)}
                  aria-invalid={!!errors.pi_license_org}
                />
                {errors.pi_license_org && <span className="hb-field-error">{errors.pi_license_org}</span>}
              </label>
              <p className="hb-meta-line">
                {t('后台将凭牌照编号在香港证监会公开记录核验您的持牌资格，无需上传文件')}
              </p>
            </div>
          )}

          <h2 className="hb-group-title">{t('专业投资者声明')}</h2>
          <p className="hb-meta-line" style={{ marginBottom: 'var(--hb-s2)' }}>
            {t('请认真阅读以下协议文件，并确认下方声明：')}
          </p>
          {/* 声明全文收进抽屉（pi-declaration），三份文件同一交互；页面不留内容预览 */}
          <HbList plain>
            <HbRow label={t('《专业投资者业务条款及风险披露声明书》')} chevron onClick={() => setViewingDoc('pi-terms')} />
            <HbRow label={t('《私隐政策》')} chevron onClick={() => setViewingDoc('privacy-policy')} />
            <HbRow label={t('《专业投资者声明》')} chevron onClick={() => setViewingDoc('pi-declaration')} />
          </HbList>

          <label className="hb-check" style={{ marginTop: 'var(--hb-s3)' }}>
            <input
              type="checkbox"
              checked={formData.pi_certified}
              onChange={(e) => update('pi_certified', e.target.checked)}
            />
            <span>{t('本人已阅读并同意上述声明，确认签署专业投资者声明')}</span>
          </label>
          {errors.pi_certified && <span className="hb-field-error">{errors.pi_certified}</span>}

          <div className="hb-note">
            <AlertCircle size={14} aria-hidden="true" />
            <div className="hb-note-body">
              {formData.pi_type === 'asset'
                ? t('《证券及期货条例》附表1定义的专业投资者，您需持有至少 HK$8,000,000 的投资组合')
                : t('《证券及期货条例》附表1定义的专业投资者，持牌资格将凭 SFC NO 在证监会公开记录核验')}
            </div>
          </div>
        </div>

        <HbFlowCta>
          <HbButton block onClick={handleSubmit}>{t('确认提交')}</HbButton>
        </HbFlowCta>

        {/* 退出确认（2026-12-06）：退出 = 离开认证流程，统一落「个人信息」 */}
        <HbSheet open={showExitConfirm} title={t('退出专业投资者认证？')} onClose={() => setShowExitConfirm(false)}>
          <p className="hb-sheet-note">{t('退出后已填写的内容不会保留，下次需要重新填写。')}</p>
          <div className="hb-btnrow">
            <HbButton variant="outline" block onClick={() => exitFlow(t('已退出认证'))}>{t('离开')}</HbButton>
            <HbButton block onClick={() => setShowExitConfirm(false)}>{t('继续填写')}</HbButton>
          </div>
        </HbSheet>
        {/* PI 条款文档弹窗 */}
        {viewingDoc && <AgreementModal agreementId={viewingDoc} onClose={() => setViewingDoc(null)} />}
      </div>
    </div>
  );
}
