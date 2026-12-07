import { useState, useEffect } from "react";
import { Check, AlertCircle, Globe, ChevronDown } from "lucide-react";
import { useLang } from "../i18n";
import { currentUser, updateKycProfile, submitKyc } from "../mock/data";
import { HbButton, HbSheet } from "../ui/components";
import { HbFlowHead, HbFlowCta, HbPicker, HbUpload, savedUpload } from "../ui/flow";
import "../ui/tokens.css";
import "../ui/kit.css";

// KYC 第 3 步：地址证明 + 财务资料 + CRS（2026-12-02 迁到新基座）
// 只换视图：地址证明文件、就业状态、收入来源、税务居民地与逐地 TIN/无编号原因、
// 声明勾选与校验规则全部原样；提交仍落 updateKycProfile 并进入第 4 步银行转账认证。
export default function KYCAddressProof({ navigate, exitFlow, setToast }) {
  const { t } = useLang();
  const profile = currentUser.kyc_profile || {};
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const [addressDocType, setAddressDocType] = useState(profile.addressProofType || "utility");
  const [addressFile, setAddressFile] = useState(savedUpload(profile.addressProof));
  const [errors, setErrors] = useState({});

  // B 组（2026-10-16）：POF 瘦身——就业状态 + 收入来源，风险评级最低素材
  const [employmentStatus, setEmploymentStatus] = useState(profile.employmentStatus || "");
  const [incomeSources, setIncomeSources] = useState(profile.incomeSources || []);

  // CRS/FATCA 税务居民身份字段（2026-08-26 新增；2026-10-16 C 组改造：
  // 逐地 TIN 或无 TIN 原因三选，取消「仅 US 要 TIN」特判；上限 5 个申报地）
  const [taxResidencies, setTaxResidencies] = useState(profile.taxResidencies || []);
  const [taxDetails, setTaxDetails] = useState(profile.taxDetails || {});
  const [crsDeclared, setCrsDeclared] = useState(profile.crsDeclared || false);

  const EMPLOYMENT_OPTIONS = [
    { value: 'employed', label: t('受雇') },
    { value: 'self_employed', label: t('自雇') },
    { value: 'retired', label: t('退休') },
    { value: 'other', label: t('其他') },
  ];
  const INCOME_SOURCE_OPTIONS = [
    { value: 'salary', label: t('薪金') },
    { value: 'business', label: t('经营收入') },
    { value: 'investment', label: t('投资收益') },
    { value: 'rent', label: t('租金收入') },
    { value: 'inheritance', label: t('继承或赠与') },
    { value: 'pension', label: t('退休金') },
    { value: 'other', label: t('其他') },
  ];
  const NO_TIN_REASONS = [
    { value: 'not_issued', label: t('我的税务管辖区并没有向其居民发出税务编号') },
    { value: 'not_required', label: t('税务管辖区的主管机关毋须你披露税务编号') },
    { value: 'cannot_obtain', label: t('我不能取得税务编号') },
  ];
  const ADDRESS_DOC_TYPE_OPTIONS = [
    { value: 'utility', label: t('水电费账单') },
    { value: 'bank', label: t('银行月结单') },
    { value: 'gov', label: t('其他带姓名及地址的文件') },
  ];
  const [picker, setPicker] = useState(null);        // 'docType'
  const [noTinPicker, setNoTinPicker] = useState(null); // 税务居民地 code（多实例共用一个弹层）
  const [scrollToError, setScrollToError] = useState(false);

  // 提交校验失败后滚到第一个错误字段（effect 在 DOM 提交之后运行，时序可靠）
  useEffect(() => {
    if (!scrollToError) return;
    const el = document.querySelector('.hb-field-error');
    if (el) el.scrollIntoView({ block: 'center' });
    setScrollToError(false);
  }, [scrollToError]);
  const TAX_RESIDENCY_MAX = 5;
  const COUNTRY_OPTIONS = [
    { value: 'HK', label: t('中国香港') },
    { value: 'CN', label: t('中国大陆') },
    { value: 'US', label: t('美国') },
    { value: 'SG', label: t('新加坡') },
    { value: 'GB', label: t('英国') },
    { value: 'OTHER', label: t('其他') },
  ];
  const countryLabel = (code) => (COUNTRY_OPTIONS.find(c => c.value === code) || {}).label || code;

  const handleAddressUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    // FileReader 转 base64 存 profile，后台审核可真实预览地址证明原件
    const reader = new FileReader();
    reader.onload = () => {
      setAddressFile({ name: file.name, size: file.size, dataUrl: reader.result });
      if (errors.address) setErrors(prev => ({ ...prev, address: null }));
    };
    reader.readAsDataURL(file);
  };

  // 税务居民地多选切换（上限 5，CRS 申报地上限）
  const toggleTaxResidency = (country) => {
    setTaxResidencies(prev => {
      let next;
      if (prev.includes(country)) {
        next = prev.filter(c => c !== country);
      } else {
        if (prev.length >= TAX_RESIDENCY_MAX) {
          setErrors(prev2 => ({ ...prev2, taxResidencies: t("最多选择 5 个税务居民地") }));
          return prev;
        }
        next = [...prev, country];
      }
      if (errors.taxResidencies) setErrors(prev2 => ({ ...prev2, taxResidencies: null }));
      return next;
    });
  };

  // 单个申报地的 TIN 信息更新：tin 与无编号原因互斥
  const updateTaxDetail = (code, patch) => {
    setTaxDetails(prev => {
      const cur = prev[code] || { tin: "", noTinReason: "", noTinNote: "" };
      const next = { ...cur, ...patch };
      // 填 TIN 时清无编号原因；选原因时清 TIN（cannot_obtain 的说明除外）
      if (patch.tin !== undefined) { next.noTinReason = ""; next.noTinNote = ""; }
      if (patch.noTinReason !== undefined && patch.noTinReason !== 'cannot_obtain') { next.tin = ""; next.noTinNote = ""; }
      const merged = { ...prev, [code]: next };
      if (errors.taxDetails) setErrors(prev2 => ({ ...prev2, taxDetails: null }));
      return merged;
    });
  };

  const validateForm = () => {
    const newErrors = {};
    if (!addressFile) newErrors.address = t("请上传地址证明");
    // B 组校验
    if (!employmentStatus) newErrors.employmentStatus = t("请选择就业状态");
    if (incomeSources.length === 0) newErrors.incomeSources = t("请至少选择一项收入来源");
    // CRS 校验（C 组：每个申报地须有 TIN 或无编号原因；cannot_obtain 须说明）
    if (taxResidencies.length === 0) newErrors.taxResidencies = t("请至少选择一个税务居民地");
    const missing = taxResidencies.some(code => {
      const d = taxDetails[code] || {};
      if (d.tin) return false;
      if (!d.noTinReason) return true;
      if (d.noTinReason === 'cannot_obtain' && !(d.noTinNote || '').trim()) return true;
      return false;
    });
    if (missing) newErrors.taxDetails = t("每个税务居民地需填写税务编号或选择无编号原因");
    if (!crsDeclared) newErrors.crsDeclared = t("请勾选声明");
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validateForm()) {
      // 校验失败：置标记，交给 effect 在 DOM 提交后滚到第一个错误字段，
      // 避免报错在视口外看不到（同步 querySelector 拿不到未提交的 DOM；rAF/smooth 在后台标签页会被冻结，2026-11-05）
      setScrollToError(true);
      return;
    }
    // 纯 CDD 提交（2026-09-15 裁决：KYC 内声明/电子签署模块移除——签署责任由注册（协议成立）/PI（认定程序）/SPV（交易签署）三节点承担）
    updateKycProfile({
      addressProofType: addressDocType,
      addressProof: addressFile,
      employmentStatus,
      incomeSources,
      taxResidencies: taxResidencies,
      taxDetails: taxDetails,
      crsDeclared: crsDeclared,
    });
    // 首期无出入金（2026-12-02）：KYC 收敛为三步，提交点前移到本页。
    // 第 4 步「银行转账认证」（首卡 + 首充）页面保留待二期，路由与入口已摘下；
    // 提交失败（已通过/审核中）不跳转，避免「假象页」（数据校验优先于 UI 反馈）。
    if (!submitKyc()) {
      setToast(t('提交失败，请稍后重试'));
      return;
    }
    navigate("kyc-submitted");
  };

  const docTypeLabel = (ADDRESS_DOC_TYPE_OPTIONS.find(o => o.value === addressDocType) || {}).label || '';

  return (
    <div className="hb-app">
      <div className="hb-page hb-flow-page">
        <HbFlowHead
          title={t('地址证明')}
          current={2}
          total={3}
          onClose={() => setShowExitConfirm(true)}
          closeLabel={t('关闭')}
        />

        <div className="hb-body">
          <h2 className="hb-group-title">{t('地址证明')}</h2>
          <p className="hb-meta-line" style={{ marginBottom: 'var(--hb-s4)' }}>
            {t('请提供近三个月内发出的地址证明文件')}
          </p>

          <div className="hb-field">
            <span>{t('证明类型')}</span>
            <button type="button" className="hb-field-trigger" onClick={() => setPicker('docType')}>
              <span>{docTypeLabel}</span>
              <ChevronDown size={18} aria-hidden="true" style={{ color: 'var(--hb-muted)' }} />
            </button>
          </div>

          <div className="hb-field">
            <span>{t('上传地址证明')}</span>
            <HbUpload
              label={t('点击上传地址证明')}
              hint={t('支持 JPG、PNG、PDF，不超过 10MB')}
              file={addressFile}
              error={errors.address}
              onPick={handleAddressUpload}
              accept="image/*,application/pdf"
            />
            <div className="hb-note">
              <AlertCircle size={14} aria-hidden="true" />
              <div className="hb-note-body">{t('文件须显示姓名及地址，且发出日期在三个月内')}</div>
            </div>
          </div>

          <h2 className="hb-group-title">{t('财务资料')}</h2>
          <p className="hb-meta-line" style={{ marginBottom: 'var(--hb-s4)' }}>
            {t('用于客户风险评级，信息仅用于合规审查')}
          </p>

          <div className="hb-field">
            <span>{t('就业状态')}</span>
            <div className="hb-optionrow">
              {EMPLOYMENT_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={employmentStatus === opt.value}
                  onClick={() => {
                    setEmploymentStatus(opt.value);
                    if (errors.employmentStatus) setErrors(prev => ({ ...prev, employmentStatus: null }));
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {errors.employmentStatus && <span className="hb-field-error">{errors.employmentStatus}</span>}
          </div>

          <div className="hb-field">
            <span>{t('收入来源（可多选）')}</span>
            <div className="hb-chipwrap">
              {INCOME_SOURCE_OPTIONS.map(opt => {
                const on = incomeSources.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    className={`hb-chip hb-chip--gold${on ? ' is-on' : ''}`}
                    aria-pressed={on}
                    onClick={() => {
                      setIncomeSources(prev => (prev.includes(opt.value) ? prev.filter(v => v !== opt.value) : [...prev, opt.value]));
                      if (errors.incomeSources) setErrors(prev => ({ ...prev, incomeSources: null }));
                    }}
                  >
                    {on ? <Check size={13} aria-hidden="true" style={{ marginRight: 4 }} /> : null}
                    {opt.label}
                  </button>
                );
              })}
            </div>
            {errors.incomeSources && <span className="hb-field-error">{errors.incomeSources}</span>}
          </div>

          <h2 className="hb-group-title">{t('CRS/FATCA 税务居民身份自我证明')}</h2>
          <p className="hb-meta-line" style={{ marginBottom: 'var(--hb-s4)' }}>
            {t('香港自动交换信息（AEOI）制度要求，开户必填')}
          </p>

          <div className="hb-field">
            <span>
              <Globe size={13} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
              {t('税务居民身份（可多选）')}
            </span>
            <div className="hb-chipwrap">
              {COUNTRY_OPTIONS.map(country => {
                const on = taxResidencies.includes(country.value);
                return (
                  <button
                    key={country.value}
                    type="button"
                    className={`hb-chip hb-chip--gold${on ? ' is-on' : ''}`}
                    aria-pressed={on}
                    onClick={() => toggleTaxResidency(country.value)}
                  >
                    {on ? <Check size={13} aria-hidden="true" style={{ marginRight: 4 }} /> : null}
                    {country.label}
                  </button>
                );
              })}
            </div>
            <p className="hb-meta-line" style={{ marginTop: 6 }}>
              {t('最多选择 5 个')} · {taxResidencies.length}/5
            </p>
            {errors.taxResidencies && <span className="hb-field-error">{errors.taxResidencies}</span>}
          </div>

          {/* 逐地税务编号 / 无编号原因（C 组：取消仅 US 特判，每个申报地同一逻辑） */}
          {taxResidencies.length > 0 && (
            <div className="hb-field">
              <span>{t('税务编号（TIN）')}</span>
              {taxResidencies.map(code => {
                const d = taxDetails[code] || { tin: "", noTinReason: "", noTinNote: "" };
                const reasonLabel = d.noTinReason
                  ? (NO_TIN_REASONS.find(r => r.value === d.noTinReason) || {}).label
                  : '';
                return (
                  <div key={code} className="hb-subform">
                    <strong className="hb-subform-title">{countryLabel(code)}</strong>
                    <label className="hb-field" style={{ margin: 0 }}>
                      <input
                        type="text"
                        placeholder={t('输入税务编号')}
                        value={d.tin}
                        onChange={e => updateTaxDetail(code, { tin: e.target.value })}
                      />
                    </label>
                    <div className="hb-orline">{t('或')}</div>
                    <button
                      type="button"
                      className="hb-field-trigger"
                      onClick={() => setNoTinPicker(code)}
                    >
                      <span className={reasonLabel ? undefined : 'is-placeholder'}>
                        {reasonLabel || t('无税务编号？选择原因')}
                      </span>
                      <ChevronDown size={18} aria-hidden="true" style={{ color: 'var(--hb-muted)' }} />
                    </button>
                    {d.noTinReason === 'cannot_obtain' && (
                      <label className="hb-field" style={{ margin: 'var(--hb-s2) 0 0' }}>
                        <input
                          type="text"
                          placeholder={t('请说明不能取得的原因')}
                          value={d.noTinNote}
                          onChange={e => updateTaxDetail(code, { noTinNote: e.target.value })}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
              {errors.taxDetails && <span className="hb-field-error">{errors.taxDetails}</span>}
            </div>
          )}

          <label className="hb-check" style={{ marginTop: 'var(--hb-s2)' }}>
            <input
              type="checkbox"
              checked={crsDeclared}
              onChange={(e) => {
                setCrsDeclared(e.target.checked);
                if (errors.crsDeclared) setErrors(prev => ({ ...prev, crsDeclared: null }));
              }}
            />
            <span>{t('本人声明上述税务居民身份信息真实完整；如身份变化将在 30 日内通知平台')}</span>
          </label>
          {errors.crsDeclared && <span className="hb-field-error">{errors.crsDeclared}</span>}

          <div className="hb-note">
            <AlertCircle size={14} aria-hidden="true" />
            <div className="hb-note-body">
              {t('根据香港《税务条例》（第112章）及共同申报准则（CRS），您有义务提供税务居民身份信息。虚假申报可能面临法律后果。')}
            </div>
          </div>
        </div>

        <HbFlowCta>
          <HbButton block onClick={handleSubmit}>{t('提交审核')}</HbButton>
        </HbFlowCta>

        {/* 退出确认（2026-12-06）：没有草稿，离开 = 退出流程（统一落「个人信息」） */}
        <HbSheet open={showExitConfirm} title={t('退出实名认证？')} onClose={() => setShowExitConfirm(false)}>
          <p className="hb-sheet-note">{t('退出后需从第 1 步重新开始；已提交过的步骤会保留，本步尚未提交的内容不会保留。')}</p>
          <div className="hb-btnrow">
            <HbButton variant="outline" block onClick={() => exitFlow(t('已退出认证'))}>{t('离开')}</HbButton>
            <HbButton block onClick={() => setShowExitConfirm(false)}>{t('继续填写')}</HbButton>
          </div>
        </HbSheet>

        <HbPicker
          open={picker === 'docType'}
          title={t('证明类型')}
          options={ADDRESS_DOC_TYPE_OPTIONS}
          value={addressDocType}
          onSelect={v => setAddressDocType(v)}
          onClose={() => setPicker(null)}
        />
        <HbPicker
          open={!!noTinPicker}
          title={t('无税务编号？选择原因')}
          options={NO_TIN_REASONS}
          value={noTinPicker ? (taxDetails[noTinPicker] || {}).noTinReason : null}
          onSelect={v => updateTaxDetail(noTinPicker, { noTinReason: v })}
          onClose={() => setNoTinPicker(null)}
        />
      </div>
    </div>
  );
}
