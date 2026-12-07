import { useState } from "react";
import { ShieldCheck, Calendar, Globe, ChevronDown, AlertCircle } from "lucide-react";
import { useLang } from "../i18n";
import { currentUser, updateKycProfile } from "../mock/data";
import DateWheelPicker from "../components/DateWheelPicker";
import { HbButton, HbSheet } from "../ui/components";
import { HbFlowHead, HbFlowCta, HbPicker } from "../ui/flow";
import "../ui/tokens.css";
import "../ui/kit.css";

// KYC 第 1 步：基本信息（2026-12-02 迁到新基座）
//
// 只换视图：字段名、校验规则、提交字段（含 fullName/fullNameEn 的桥梁）、PEP 分支一律不动。
// 三个结构性变化：
// 1) 顶栏从「退出登录 + 假居中占位」换成「关闭 + 第几步」：认证途中离开不是登出；
//    没有草稿，离开 = 退出流程（统一落「个人信息」），下次从第 1 步重新开始；
// 2) 四段文字的步骤条换成一条进度线：320 宽与英文长标签都不会挤；
// 3) 原生卡片 + 内联样式换成 .hb-field / .hb-choice，主按钮固定在页面底部。
export default function KYCStart({ navigate, exitFlow }) {
  const { t, lang } = useLang();
  const profile = currentUser.kyc_profile || {};
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [picker, setPicker] = useState(null);   // 'nationality' | 'pepPosition'

  // 选择类字段统一底部弹层（2026-11-05：原生 select 是网页语言，APP 用 BottomPicker）
  const NATIONALITY_OPTIONS = [
    { value: 'HK', label: t('中国香港') },
    { value: 'CN', label: t('中国大陆') },
    { value: 'MO', label: t('中国澳门') },
    { value: 'TW', label: t('中国台湾') },
    { value: 'GB', label: t('英国') },
    { value: 'US', label: t('美国') },
    { value: 'SG', label: t('新加坡') },
    { value: 'OTHER', label: t('其他') },
  ];
  const PEP_POSITION_OPTIONS = [
    { value: 'political', label: t('政治人物') },
    { value: 'government', label: t('政府官员') },
    { value: 'soe_executive', label: t('国有企业高管') },
    { value: 'intl_org', label: t('国际组织负责人') },
    { value: 'other', label: t('其他') },
  ];

  // E1（2026-10-16）：英文姓名拆姓氏/名字两框；旧数据只有 name_en 时按首空格拆（香港习惯姓在前，如 CHAN Tai Man）
  const legacyName = profile.name_en || "";
  const [formData, setFormData] = useState({
    name_en_last: profile.name_en_last || (legacyName ? legacyName.split(/\s+/)[0] : ""),
    name_en_first: profile.name_en_first || (legacyName ? legacyName.split(/\s+/).slice(1).join(" ") : ""),
    name_cn: profile.name_cn || "",
    gender: profile.gender || "",
    nationality: profile.nationality || "",
    birth_date: profile.birthDate || "",
    // PEP声明字段（2026-08-26 新增：合规要求 §3.15.2）
    pep_declared: profile.pepDeclared || "",   // 'yes' | 'no' | ''
    pep_position_type: profile.pepPositionType || "",   // 职务类型
    pep_organization: profile.pepOrganization || "",    // 所在机构
    pep_tenure: profile.pepTenure || "",               // 任职时间
  });
  const [errors, setErrors] = useState({});
  const [showDateSheet, setShowDateSheet] = useState(false);

  const update = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: null }));
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.name_en_last) newErrors.name_en_last = t("请输入英文姓氏");
    if (!formData.name_en_first) newErrors.name_en_first = t("请输入英文名字");
    if (!formData.name_cn) newErrors.name_cn = t("请输入中文姓名");
    if (!formData.gender) newErrors.gender = t("请选择性别");
    if (!formData.nationality) newErrors.nationality = t("请选择国籍");
    if (!formData.birth_date) newErrors.birth_date = t("请输入出生日期");
    // PEP声明验证（2026-08-26 新增）
    if (!formData.pep_declared) newErrors.pep_declared = t("请选择是否为政治敏感人物");
    if (formData.pep_declared === 'yes') {
      if (!formData.pep_position_type) newErrors.pep_position_type = t("请选择职务类型");
      if (!formData.pep_organization) newErrors.pep_organization = t("请输入所在机构");
      if (!formData.pep_tenure) newErrors.pep_tenure = t("请输入任职时间");
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validateForm()) return;
    const nameEn = `${formData.name_en_last} ${formData.name_en_first}`.trim();
    updateKycProfile({
      name_en_last: formData.name_en_last,
      name_en_first: formData.name_en_first,
      name_en: nameEn,
      name_cn: formData.name_cn,
      // 同步后台展示字段：submitKyc 快照读 fullName/fullNameEn，此前表单从不写这两个键，
      // 新用户走完流程后台英文名/中文名恒为空（快照白名单错位，随 E1/E2 一并闭合）
      fullName: formData.name_cn,
      fullNameEn: nameEn,
      gender: formData.gender,
      nationality: formData.nationality,
      birthDate: formData.birth_date,
      // PEP声明数据（2026-08-26 新增）
      pepDeclared: formData.pep_declared,
      pepPositionType: formData.pep_position_type,
      pepOrganization: formData.pep_organization,
      pepTenure: formData.pep_tenure,
    });
    navigate("kyc-id-upload");
  };

  const nationalityLabel = formData.nationality
    ? (NATIONALITY_OPTIONS.find(o => o.value === formData.nationality) || {}).label
    : '';
  const pepPositionLabel = formData.pep_position_type
    ? (PEP_POSITION_OPTIONS.find(o => o.value === formData.pep_position_type) || {}).label
    : '';

  return (
    <div className="hb-app">
      <div className="hb-page hb-flow-page">
        <HbFlowHead
          title={t('实名认证')}
          current={0}
          total={3}
          onClose={() => setShowExitConfirm(true)}
          closeLabel={t('关闭')}
        />

        <div className="hb-body">
          <div className="hb-flowhint">
            <ShieldCheck size={14} aria-hidden="true" />
            <span>{t('预计完成时间：5-10 分钟')}</span>
          </div>

          <h2 className="hb-group-title">{t('基本信息')}</h2>
          <p className="hb-meta-line" style={{ marginBottom: 'var(--hb-s4)' }}>
            {t('请确保姓名与证件上的信息一致')}
          </p>

          <label className="hb-field">
            <span>{t('英文姓氏（与证件一致）')}</span>
            <input
              type="text"
              placeholder={t('姓氏，如 CHAN')}
              value={formData.name_en_last}
              onChange={e => update('name_en_last', e.target.value)}
              aria-invalid={!!errors.name_en_last}
            />
            {errors.name_en_last && <span className="hb-field-error">{errors.name_en_last}</span>}
          </label>

          <label className="hb-field">
            <span>{t('英文名字（与证件一致）')}</span>
            <input
              type="text"
              placeholder={t('名字，如 Tai Man')}
              value={formData.name_en_first}
              onChange={e => update('name_en_first', e.target.value)}
              aria-invalid={!!errors.name_en_first}
            />
            {errors.name_en_first && <span className="hb-field-error">{errors.name_en_first}</span>}
          </label>

          <label className="hb-field">
            <span>{t('中文姓名')}</span>
            <input
              type="text"
              placeholder={t('例如：陈大文')}
              value={formData.name_cn}
              onChange={e => update('name_cn', e.target.value)}
              aria-invalid={!!errors.name_cn}
            />
            {errors.name_cn && <span className="hb-field-error">{errors.name_cn}</span>}
          </label>

          <div className="hb-field">
            <span>{t('性别')}</span>
            <div className="hb-optionrow">
              {['M', 'F'].map(g => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={formData.gender === g}
                  onClick={() => update('gender', g)}
                >
                  {g === 'M' ? t('男') : t('女')}
                </button>
              ))}
            </div>
            {errors.gender && <span className="hb-field-error">{errors.gender}</span>}
          </div>

          <div className="hb-field">
            <span>
              <Globe size={13} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
              {t('国籍')}
            </span>
            <button
              type="button"
              className="hb-field-trigger"
              onClick={() => setPicker('nationality')}
            >
              <span className={nationalityLabel ? undefined : 'is-placeholder'}>
                {nationalityLabel || t('请选择国籍')}
              </span>
              <ChevronDown size={18} aria-hidden="true" style={{ color: 'var(--hb-muted)' }} />
            </button>
            {errors.nationality && <span className="hb-field-error">{errors.nationality}</span>}
          </div>

          <div className="hb-field">
            <span>
              <Calendar size={13} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
              {t('出生日期')}
            </span>
            <button
              type="button"
              className="hb-field-trigger"
              onClick={() => setShowDateSheet(true)}
            >
              <span className={formData.birth_date ? undefined : 'is-placeholder'}>
                {formData.birth_date ? formData.birth_date.replace(/-/g, '/') : t('选择出生日期')}
              </span>
              <ChevronDown size={18} aria-hidden="true" style={{ color: 'var(--hb-muted)' }} />
            </button>
            {errors.birth_date && <span className="hb-field-error">{errors.birth_date}</span>}
          </div>

          {/* PEP 声明（2026-08-26 新增：合规要求 §3.15.2） */}
          <h2 className="hb-group-title">{t('政治敏感人物声明')}</h2>
          <p className="hb-meta-line" style={{ marginBottom: 'var(--hb-s4)' }}>
            {t('根据监管要求，请确认以下信息')}
          </p>

          <div className="hb-field">
            <span>{t('您是否担任或曾担任以下职务：政治人物、政府官员、国有企业高管、国际组织负责人？')}</span>
            <div className="hb-optionrow">
              {[
                { value: 'yes', label: t('是') },
                { value: 'no', label: t('否') },
              ].map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={formData.pep_declared === opt.value}
                  onClick={() => update('pep_declared', opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {errors.pep_declared && <span className="hb-field-error">{errors.pep_declared}</span>}
          </div>

          {/* PEP 附加字段（仅选「是」时展开） */}
          {formData.pep_declared === 'yes' && (
            <>
              <div className="hb-field">
                <span>{t('职务类型')}</span>
                <button
                  type="button"
                  className="hb-field-trigger"
                  onClick={() => setPicker('pepPosition')}
                >
                  <span className={pepPositionLabel ? undefined : 'is-placeholder'}>
                    {pepPositionLabel || t('请选择职务类型')}
                  </span>
                  <ChevronDown size={18} aria-hidden="true" style={{ color: 'var(--hb-muted)' }} />
                </button>
                {errors.pep_position_type && <span className="hb-field-error">{errors.pep_position_type}</span>}
              </div>

              <label className="hb-field">
                <span>{t('所在机构')}</span>
                <input
                  type="text"
                  placeholder={t('例如：中华人民共和国国务院')}
                  value={formData.pep_organization}
                  onChange={e => update('pep_organization', e.target.value)}
                  aria-invalid={!!errors.pep_organization}
                />
                {errors.pep_organization && <span className="hb-field-error">{errors.pep_organization}</span>}
              </label>

              <label className="hb-field">
                <span>{t('任职时间')}</span>
                <input
                  type="text"
                  placeholder={t('例如：2020-至今')}
                  value={formData.pep_tenure}
                  onChange={e => update('pep_tenure', e.target.value)}
                  aria-invalid={!!errors.pep_tenure}
                />
                {errors.pep_tenure && <span className="hb-field-error">{errors.pep_tenure}</span>}
              </label>

              <div className="hb-note">
                <AlertCircle size={14} aria-hidden="true" />
                <div className="hb-note-body">
                  {t('政治敏感人物需接受增强尽调（EDD），包括资金来源证明、职务核实、高级管理层审批等。')}
                </div>
              </div>
            </>
          )}
        </div>

        <HbFlowCta>
          <HbButton block onClick={handleSubmit}>{t('下一步：上传证件')}</HbButton>
        </HbFlowCta>

        {/* 退出确认（2026-12-06）：认证页没有草稿，进度不会跨步骤保存。
            此前写「进度已保存、下次可续做」是假承诺（离开实际是上一步）。
            现在只说事实：重新从第 1 步开始，已提交过的步骤保留，本步未提交的内容丢弃。 */}
        <HbSheet open={showExitConfirm} title={t('退出实名认证？')} onClose={() => setShowExitConfirm(false)}>
          <p className="hb-sheet-note">{t('退出后需从第 1 步重新开始；已提交过的步骤会保留，本步尚未提交的内容不会保留。')}</p>
          <div className="hb-btnrow">
            <HbButton variant="outline" block onClick={() => exitFlow(t('已退出认证'))}>{t('离开')}</HbButton>
            <HbButton block onClick={() => setShowExitConfirm(false)}>{t('继续填写')}</HbButton>
          </div>
        </HbSheet>

        {/* 出生日期（iOS 紧凑模式 wheel picker） */}
        <HbSheet open={showDateSheet} title={t('选择出生日期')} onClose={() => setShowDateSheet(false)}>
          <DateWheelPicker
            value={formData.birth_date}
            onChange={v => update('birth_date', v)}
            t={t}
            lang={lang}
            minYear={1900}
            maxYear={2026}
            initialYear={1980}
          />
          <HbButton block onClick={() => setShowDateSheet(false)}>{t('完成')}</HbButton>
        </HbSheet>

        {/* 选择类字段（2026-11-05：替代原生 select） */}
        <HbPicker
          open={picker === 'nationality'}
          title={t('国籍')}
          options={NATIONALITY_OPTIONS}
          value={formData.nationality}
          onSelect={v => update('nationality', v)}
          onClose={() => setPicker(null)}
        />
        <HbPicker
          open={picker === 'pepPosition'}
          title={t('职务类型')}
          options={PEP_POSITION_OPTIONS}
          value={formData.pep_position_type}
          onSelect={v => update('pep_position_type', v)}
          onClose={() => setPicker(null)}
        />
      </div>
    </div>
  );
}
