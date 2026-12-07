import { useState, useEffect } from "react";
import { Check, AlertCircle, ShieldCheck, RotateCcw, ChevronDown } from "lucide-react";
import DateWheelPicker from "../components/DateWheelPicker";
import { useLang } from "../i18n";
import { currentUser, updateKycProfile } from "../mock/data";
import { HbButton, HbSheet } from "../ui/components";
import { HbFlowHead, HbFlowCta, HbPicker, HbUpload, savedUpload } from "../ui/flow";
import "../ui/tokens.css";
import "../ui/kit.css";

// eKYC 核验流程状态（T3 · PRD §3.10 技术证据层）
// 轻量 mock：上传证件后触发"人脸比对 + 活体检测 + 证件 OCR"模拟核验，结果落档供后台决策
const EKYC_STATE = {
  IDLE: 'idle',            // 未核验
  VERIFYING: 'verifying',  // 核验中（模拟加载）
  PASSED: 'passed',        // 核验通过
  FAILED: 'failed',        // 核验失败（可重试）
};
const EKYC_MAX_ATTEMPTS = 3; // 重试次数限制（24h 内，mock 会话级）

// KYC 第 2 步：身份证件（2026-12-02 迁到新基座）
// 只换视图：FileReader 落 base64、证件类型切换清空图片、有效期永久分支、eKYC 状态机与
// 落档字段（idDocFront/idDocBack/ekycResult）全部原样保留。
export default function KYCIdUpload({ navigate, exitFlow }) {
  const { t, lang } = useLang();
  const profile = currentUser.kyc_profile || {};
  const [showExitConfirm, setShowExitConfirm] = useState(false);

  const [idType, setIdType] = useState(profile.idDocType || "HK_ID");
  const [picker, setPicker] = useState(null);   // 'idType'
  const [scrollToError, setScrollToError] = useState(false);

  // 提交校验失败后滚到第一个错误字段（effect 在 DOM 提交之后运行，时序可靠）
  useEffect(() => {
    if (!scrollToError) return;
    const el = document.querySelector('.hb-field-error');
    if (el) el.scrollIntoView({ block: 'center' });
    setScrollToError(false);
  }, [scrollToError]);
  const ID_TYPE_OPTIONS = [
    { value: 'HK_ID', label: t('香港身份证') },
    { value: 'PASSPORT', label: t('护照') },
    { value: 'CMNH', label: t('内地通行证') },
  ];
  // 切换证件类型的副作用收敛为一个函数（select 与 BottomPicker 共用）
  const changeIdType = v => {
    setIdType(v);
    // 切换证件类型时清空已上传图片（HK ID 的图片不能证明 Passport）
    setFrontFile(null);
    setBackFile(null);
    setEkycState(EKYC_STATE.IDLE);
    setEkycResult(null);
    if (errors.front) setErrors(prev => ({ ...prev, front: null }));
    if (errors.back) setErrors(prev => ({ ...prev, back: null }));
  };
  // A 组（2026-10-16）：证件号码/有效期落结构化字段（此前仅存照片靠人工看图，OCR 已识别但无记录载体）
  const [idNumber, setIdNumber] = useState(profile.idDocNumber || "");
  const [idExpiry, setIdExpiry] = useState(profile.idDocExpiry === 'permanent' ? "" : (profile.idDocExpiry || ""));
  const [idNoExpiry, setIdNoExpiry] = useState(profile.idDocExpiry === 'permanent');
  const [showExpirySheet, setShowExpirySheet] = useState(false);   // 有效期 wheel picker 弹层（2026-11-18 替代原生 date input）
  // 回填已提交的步骤（2026-12-06）：下一步时 idDocFront / idDocBack / ekycResult 已写进
  // kyc_profile，此前初值一律 null / IDLE，退出再进来会表现成「证件号还在、图没了、
  // eKYC 要重做」。这里只读已存字段，不新增任何草稿机制。
  const [frontFile, setFrontFile] = useState(savedUpload(profile.idDocFront));
  const [backFile, setBackFile] = useState(savedUpload(profile.idDocBack));
  const [errors, setErrors] = useState({});
  // eKYC 核验状态（T3）
  const savedEkyc = profile.ekycResult && typeof profile.ekycResult === 'object' ? profile.ekycResult : null;
  const [ekycState, setEkycState] = useState(
    savedEkyc?.status === 'passed'
      ? EKYC_STATE.PASSED
      : savedEkyc?.status === 'failed'
        ? EKYC_STATE.FAILED
        : EKYC_STATE.IDLE
  );
  const [attempts, setAttempts] = useState(0);
  const [ekycResult, setEkycResult] = useState(savedEkyc);

  const handleFrontUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    // FileReader 转 base64 存 profile，后台审核可真实预览证件原件（mock 阶段替代真实上传）
    const reader = new FileReader();
    reader.onload = () => {
      setFrontFile({ name: file.name, size: file.size, dataUrl: reader.result });
      if (errors.front) setErrors(prev => ({ ...prev, front: null }));
    };
    reader.readAsDataURL(file);
  };

  const handleBackUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBackFile({ name: file.name, size: file.size, dataUrl: reader.result });
      if (errors.back) setErrors(prev => ({ ...prev, back: null }));
    };
    reader.readAsDataURL(file);
  };

  const validateForm = () => {
    const newErrors = {};
    if (!frontFile) newErrors.front = t("请上传证件正面");
    if (idType !== 'PASSPORT' && !backFile) newErrors.back = t("请上传证件背面");
    if (!idNumber) newErrors.idNumber = t("请输入证件号码");
    if (!idNoExpiry && !idExpiry) newErrors.idExpiry = t("请选择证件有效期");
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // 触发 eKYC 核验（mock：模拟人脸比对+活体检测+OCR 的 2.5s 处理）
  const runEkyc = () => {
    if (attempts >= EKYC_MAX_ATTEMPTS) {
      setEkycResult({ status: 'failed', failReason: `核验重试次数已达上限（${EKYC_MAX_ATTEMPTS} 次/24h），已转入人工审核队列` });
      setEkycState(EKYC_STATE.FAILED);
      return;
    }
    setEkycState(EKYC_STATE.VERIFYING);
    setEkycResult(null);
    // 模拟第三方服务商异步返回（~2.5s）
    setTimeout(() => {
      // mock 结果：约 90% 通过；其余失败可重试
      const passed = Math.random() > 0.1;
      const nextAttempts = attempts + 1;
      setAttempts(nextAttempts);
      if (passed) {
        const result = {
          status: 'passed',
          score: Math.round((0.88 + Math.random() * 0.11) * 100) / 100,
          vendorRef: `EKYC${Date.now()}`,
          livenessPass: true,
          ocrPass: true,
          verifiedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
          failReason: null,
        };
        setEkycResult(result);
        setEkycState(EKYC_STATE.PASSED);
        // 落档：eKYC 结果随申请入队（后台抽屉「eKYC 结果」卡读取）
        updateKycProfile({ ekycResult: result });
      } else {
        const failReasons = ['证件 OCR 信息与填写内容不一致', '活体检测未通过（疑似照片/视频翻拍）', '人脸比对相似度低于阈值'];
        const result = {
          status: 'failed',
          score: Math.round((0.5 + Math.random() * 0.3) * 100) / 100,
          vendorRef: `EKYC${Date.now()}`,
          livenessPass: Math.random() > 0.5,
          ocrPass: Math.random() > 0.5,
          verifiedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
          failReason: failReasons[Math.floor(Math.random() * failReasons.length)],
        };
        setEkycResult(result);
        setEkycState(EKYC_STATE.FAILED);
      }
    }, 2500);
  };

  const handleSubmit = () => {
    if (!validateForm()) {
      // 校验失败：置标记，交给 effect 在 DOM 提交后滚到第一个错误字段（2026-11-05）
      setScrollToError(true);
      return;
    }
    // 已通过核验 → 落档证件信息并跳转步骤③
    updateKycProfile({
      idDocType: idType,
      idDocNumber: idNumber,
      idDocExpiry: idNoExpiry ? 'permanent' : idExpiry,
      idDocFront: frontFile,
      idDocBack: backFile,
    });
    navigate("kyc-address-proof");
  };

  const idTypeLabel = (ID_TYPE_OPTIONS.find(o => o.value === idType) || {}).label || '';
  const frontLabel = idType === 'HK_ID' ? t('香港身份证正面') : idType === 'PASSPORT' ? t('护照封面') : t('通行证正面');
  const backLabel = idType === 'HK_ID' ? t('香港身份证背面') : t('通行证背面');
  const ctaLabel = ekycState === EKYC_STATE.PASSED
    ? t('下一步：地址证明')
    : ekycState === EKYC_STATE.VERIFYING
      ? t('正在核验身份...')
      : t('开始 eKYC 核验');

  return (
    <div className="hb-app">
      <div className="hb-page hb-flow-page">
        <HbFlowHead
          title={t('身份证件')}
          current={1}
          total={3}
          onClose={() => setShowExitConfirm(true)}
          closeLabel={t('关闭')}
        />

        <div className="hb-body">
          <h2 className="hb-group-title">{t('证件类型')}</h2>
          <div className="hb-field">
            <button type="button" className="hb-field-trigger" onClick={() => setPicker('idType')}>
              <span>{idTypeLabel}</span>
              <ChevronDown size={18} aria-hidden="true" style={{ color: 'var(--hb-muted)' }} />
            </button>
            <p className="hb-meta-line" style={{ marginTop: 6 }}>
              {idType === 'PASSPORT' ? t('请上传 1 张') : t('请上传 2 张（正面 + 背面）')}
            </p>
          </div>

          <h2 className="hb-group-title">{t('证件资料')}</h2>
          <label className="hb-field">
            <span>{t('证件号码')}</span>
            <input
              type="text"
              placeholder={idType === 'HK_ID' ? t('例如：A123456(7)') : idType === 'PASSPORT' ? t('例如：P12345678') : t('例如：E12345678')}
              value={idNumber}
              onChange={e => {
                setIdNumber(e.target.value);
                if (errors.idNumber) setErrors(prev => ({ ...prev, idNumber: null }));
              }}
              aria-invalid={!!errors.idNumber}
            />
            {errors.idNumber && <span className="hb-field-error">{errors.idNumber}</span>}
            <p className="hb-meta-line" style={{ marginTop: 6 }}>
              {t('须与证件影像上的号码一致，eKYC 核验时会自动比对')}
            </p>
          </label>

          <div className="hb-field">
            <span>{t('证件有效期')}</span>
            {idNoExpiry ? (
              <div className="hb-field-trigger">
                <span>{t('永久有效')}</span>
                <button
                  type="button"
                  className="hb-textbtn"
                  onClick={() => setIdNoExpiry(false)}
                >
                  {t('修改')}
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="hb-field-trigger"
                  onClick={() => setShowExpirySheet(true)}
                >
                  <span className={idExpiry ? undefined : 'is-placeholder'}>{idExpiry || t('请选择日期')}</span>
                  <ChevronDown size={18} aria-hidden="true" style={{ color: 'var(--hb-muted)' }} />
                </button>
                {errors.idExpiry && <span className="hb-field-error">{errors.idExpiry}</span>}
                <label className="hb-check" style={{ marginTop: 'var(--hb-s2)' }}>
                  <input
                    type="checkbox"
                    checked={idNoExpiry}
                    onChange={(e) => setIdNoExpiry(e.target.checked)}
                  />
                  <span>{t('证件永久有效（如香港身份证）')}</span>
                </label>
              </>
            )}
          </div>

          <h2 className="hb-group-title">{t('上传证件')}</h2>
          <div className="hb-field">
            <span>{frontLabel}</span>
            <HbUpload
              label={t('点击上传证件正面')}
              hint={t('支持 JPG、PNG，不超过 10MB')}
              file={frontFile}
              error={errors.front}
              onPick={handleFrontUpload}
            />
          </div>

          {/* 护照只有资料页，不需要背面 */}
          {idType !== 'PASSPORT' && (
            <div className="hb-field">
              <span>{backLabel}</span>
              <HbUpload
                label={t('点击上传证件背面')}
                hint={t('支持 JPG、PNG，不超过 10MB')}
                file={backFile}
                error={errors.back}
                onPick={handleBackUpload}
              />
            </div>
          )}

          <h2 className="hb-group-title">{t('eKYC 身份核验')}</h2>
          <div className="hb-field">
            {ekycState === EKYC_STATE.IDLE && (
              <div className="hb-note">
                <AlertCircle size={14} aria-hidden="true" />
                <div className="hb-note-body">
                  {t('系统将对您进行实时身份核验（人脸比对 + 活体检测 + 证件识别），核验结果将作为审核的技术依据')}
                </div>
              </div>
            )}

            {ekycState === EKYC_STATE.VERIFYING && (
              <div className="hb-note">
                <ShieldCheck size={14} aria-hidden="true" />
                <div className="hb-note-body">
                  <strong>{t('eKYC 核验中...')}</strong>
                  <span>{t('正在比对证件信息与人脸特征，请保持正对屏幕')}</span>
                </div>
              </div>
            )}

            {ekycState === EKYC_STATE.PASSED && ekycResult && (
              <div className="hb-note hb-note--ok">
                <Check size={14} aria-hidden="true" />
                <div className="hb-note-body">
                  <strong>{t('核验通过')}</strong>
                  <span>
                    {t('人脸比对相似度')} {Math.round(ekycResult.score * 100)}% · {t('活体检测：通过')} · {t('证件识别：通过')}
                  </span>
                  <span>{t('核验参考号')}：{ekycResult.vendorRef}</span>
                </div>
              </div>
            )}

            {ekycState === EKYC_STATE.FAILED && ekycResult && (
              <div className="hb-danger-note">
                <AlertCircle size={18} aria-hidden="true" />
                <p>
                  <strong>{t('核验未通过')}</strong>
                  <br />
                  {t('原因')}：{t(ekycResult.failReason)}
                  <br />
                  {attempts >= EKYC_MAX_ATTEMPTS
                    ? t('重试次数已达上限，将转入人工审核队列，请耐心等待')
                    : t('您还可以重试 {n} 次（24 小时内）').replace('{n}', EKYC_MAX_ATTEMPTS - attempts)}
                </p>
              </div>
            )}

            {ekycState === EKYC_STATE.FAILED && attempts < EKYC_MAX_ATTEMPTS && (
              <HbButton variant="outline" block onClick={runEkyc}>
                <RotateCcw size={15} aria-hidden="true" />
                {t('重新核验')}
              </HbButton>
            )}

            <div className="hb-note">
              <AlertCircle size={14} aria-hidden="true" />
              <div className="hb-note-body">{t('请确保证件照片清晰可辨，边角完整无遮挡')}</div>
            </div>
          </div>
        </div>

        <HbFlowCta>
          <HbButton
            block
            disabled={ekycState !== EKYC_STATE.PASSED && (ekycState === EKYC_STATE.VERIFYING || !frontFile || (idType !== 'PASSPORT' && !backFile))}
            onClick={ekycState === EKYC_STATE.PASSED ? handleSubmit : runEkyc}
          >
            {ctaLabel}
          </HbButton>
        </HbFlowCta>

        {/* 退出确认（2026-12-06）：没有草稿，离开 = 退出流程（统一落「个人信息」） */}
        <HbSheet open={showExitConfirm} title={t('退出实名认证？')} onClose={() => setShowExitConfirm(false)}>
          <p className="hb-sheet-note">{t('退出后需从第 1 步重新开始；已提交过的步骤会保留，本步尚未提交的内容不会保留。')}</p>
          <div className="hb-btnrow">
            <HbButton variant="outline" block onClick={() => exitFlow(t('已退出认证'))}>{t('离开')}</HbButton>
            <HbButton block onClick={() => setShowExitConfirm(false)}>{t('继续填写')}</HbButton>
          </div>
        </HbSheet>

        {/* 证件有效期 wheel picker 弹层（2026-11-18：替代原生 date input） */}
        <HbSheet open={showExpirySheet} title={t('选择证件有效期')} onClose={() => setShowExpirySheet(false)}>
          <DateWheelPicker
            value={idExpiry}
            onChange={v => {
              setIdExpiry(v);
              if (errors.idExpiry) setErrors(prev => ({ ...prev, idExpiry: null }));
            }}
            t={t}
            lang={lang}
            minYear={2026}
            maxYear={2046}
            initialYear={2031}
          />
          <HbButton block onClick={() => setShowExpirySheet(false)}>{t('完成')}</HbButton>
        </HbSheet>

        <HbPicker
          open={picker === 'idType'}
          title={t('证件类型')}
          options={ID_TYPE_OPTIONS}
          value={idType}
          onSelect={changeIdType}
          onClose={() => setPicker(null)}
        />
      </div>
    </div>
  );
}
