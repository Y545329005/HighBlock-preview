import { Check, Upload, X } from 'lucide-react';
import { HbList, HbRow, HbSheet } from './components';
import { useLang } from '../i18n';

// 认证流程壳（2026-12-02 · KYC / PI 迁移到新基座时抽出来）
//
// 原来的 KYC 五页各自画了一套吸顶头：左占位 60px 假居中、右侧「退出登录」文本、
// 四段带文字的步骤条。三个问题：
// 1) 认证途中不是登出场景——点「退出登录」要弹确认，语义还和真正登出撞车；
// 2) 四段文字在 320 宽 + 英文长标签下放不下；
// 3) 四页各写一遍，动一处要改四处。
//
// 现在：头只有「关闭 / 标题 / 第几步」，进度用一条 3px 的线承担（不写步骤名，
// 每一步是什么由正文的组标题回答）。关闭只离开流程，进度由数据层按步保存。
export function HbFlowHead({ title, current, total, onClose, closeLabel }) {
  const pct = Math.max(0, Math.min(1, (current + 1) / total));
  return (
    <div className="hb-sticky hb-sticky--flow">
      <div className="hb-flowhead">
        <button type="button" className="hb-back" aria-label={closeLabel} onClick={onClose}>
          <X size={20} />
        </button>
        <span className="hb-flowhead-title">{title}</span>
        <span className="hb-flowhead-count">{current + 1}/{total}</span>
      </div>
      <div
        className="hb-flowprog"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={current + 1}
      >
        <i style={{ width: `${pct * 100}%` }} />
      </div>
    </div>
  );
}

// 底部固定主按钮：认证流程每页只有一件事要做，按钮不跟着内容滚
export function HbFlowCta({ children }) {
  return <div className="hb-flow-cta">{children}</div>;
}

// 选择类字段的底部弹层（替代旧 BottomPicker 的皮肤）：
// 同一份选项、同一个回调，只把「网页风格的列表」换成新基座的行式 + 金勾
export function HbPicker({ open, title, options, value, onSelect, onClose }) {
  return (
    <HbSheet open={open} title={title} onClose={onClose}>
      <HbList plain>
        {options.map((opt) => (
          <HbRow
            key={opt.value}
            label={opt.label}
            value={opt.value === value ? <Check size={16} className="hb-checkmark" aria-hidden="true" /> : null}
            onClick={
              opt.disabled
                ? undefined
                : () => {
                  onSelect(opt.value);
                  onClose();
                }
            }
          />
        ))}
      </HbList>
    </HbSheet>
  );
}

// 证件/证明上传位（KYC 各步共用）：未选时是虚线框，选中后转实线 + 文件名 + 「重新选择」
// 已落库值 → HbUpload 需要的 { name } 形状：历史种子存的是路径字符串
// （images/demo-id-front.jpg），新数据存 { name, size, dataUrl }。
// 回填已提交步骤时必须用它，否则重进步骤会显示成「未上传」（2026-12-06）。
export function savedUpload(v) {
  if (!v) return null;
  if (typeof v === 'string') return { name: v.split('/').pop() };
  return v;
}
export function HbUpload({ label, hint, file, error, onPick, accept = 'image/*' }) {
  const { t: t_ } = useLang();
  return (
    <>
      <label className={`hb-upload${file ? ' is-filled' : ''}`}>
        <input type="file" accept={accept} onChange={onPick} />
        {file ? (
          <>
            <Check size={20} aria-hidden="true" />
            <span className="hb-upload-name">{file.name}</span>
            <span className="hb-upload-hint">{t_('重新选择')}</span>
          </>
        ) : (
          <>
            <Upload size={22} aria-hidden="true" />
            <span className="hb-upload-text">{label}</span>
            {hint ? <span className="hb-upload-hint">{hint}</span> : null}
          </>
        )}
      </label>
      {error ? <span className="hb-field-error">{error}</span> : null}
    </>
  );
}
