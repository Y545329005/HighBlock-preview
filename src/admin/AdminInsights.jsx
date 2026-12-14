import { useMemo, useRef, useState } from 'react';
import { FileText, Upload } from 'lucide-react';
import { INSIGHTS } from '../mock/insights';
import { getResearchFile, uploadResearchFile, researchDeliveryConfig } from '../mock/data';

/* ===== 研报管理（2026-12-14）=====
   研报内容由投研部门提供，平台只负责「上传 PDF → 用户发送到邮箱时作为附件」。
   本页只做上传/替换，不编辑正文、不做发布审批。
   原型只记录文件名与大小（不存真实字节）；生产接对象存储后由后端返回文件地址。 */

const fmt = (n) => `${Number(n) < 0.1 ? Number(n).toFixed(2) : Number(n).toFixed(1)} MB`;

export default function AdminInsights({ admin }) {
  const [tick, setTick] = useState(0);
  const [msg, setMsg] = useState('');
  const inputRefs = useRef({});
  const operator = admin?.name || '运营后台';

  const rows = useMemo(() => INSIGHTS.map((it) => ({
    ...it,
    file: getResearchFile(it.id),
  })), [tick]);

  const onPick = (id) => {
    const input = inputRefs.current[id];
    if (input) input.click();
  };

  const onFile = (id, e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) {
      setMsg('请选择 PDF 文件');
      return;
    }
    const sizeMb = Math.max(0.01, Math.round((f.size / (1024 * 1024)) * 100) / 100);
    const res = uploadResearchFile(id, { name: f.name, sizeMb }, { operator });
    if (res.ok === false) {
      setMsg(res.error || '上传失败');
      return;
    }
    setMsg(`已上传「${f.name}」，用户在研报页即可发送到邮箱`);
    setTick((n) => n + 1);
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>研报管理</h1>
        <span className="text-muted admin-header-summary">
          共 {rows.length} 篇 · 附件上限 {researchDeliveryConfig.attachMaxMb} MB
        </span>
      </div>

      <p className="admin-form-hint" style={{ marginBottom: 12 }}>
        研报正文由投研部门提供。这里只维护邮件附件用的 PDF；上传后用户点「发送到邮箱」即以附件发送。
      </p>
      {msg ? <p className="text-muted admin-header-summary" style={{ marginBottom: 8 }}>{msg}</p> : null}

      <div className="admin-table">
        <div className="admin-table-header">
          <span className="col-name">研报</span>
          <span className="col-date">日期</span>
          <span className="col-note">文件</span>
          <span className="col-type">大小</span>
          <span className="col-date">更新时间</span>
          <span className="col-actions">操作</span>
        </div>
        {rows.map((it) => (
          <div key={it.id} className="admin-table-row">
            <span className="col-name">
              <strong>{it.title.zh}</strong>
              <span className="text-muted text-sm">{it.sectors.map((s) => s).join(' · ')}</span>
            </span>
            <span className="col-date">{it.date}</span>
            <span className="col-note">
              {it.file ? (
                <span className="admin-inline-icon"><FileText size={14} /> {it.file.name}</span>
              ) : (
                <span className="text-muted">待上传</span>
              )}
            </span>
            <span className="col-type">{it.file ? fmt(it.file.sizeMb) : '—'}</span>
            <span className="col-date">{it.file ? `${it.file.uploadedAt} · ${it.file.uploadedBy}` : '—'}</span>
            <span className="col-actions">
              <input
                ref={(el) => { inputRefs.current[it.id] = el; }}
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => onFile(it.id, e)}
              />
              <button className="btn btn-sm btn-secondary" onClick={() => onPick(it.id)}>
                <Upload size={14} /> {it.file ? '替换 PDF' : '上传 PDF'}
              </button>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
