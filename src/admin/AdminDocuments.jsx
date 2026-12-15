import { useEffect, useState } from 'react';
import { FileText, Plus, Trash2, X } from 'lucide-react';
import {
  documentAssets, createDocumentAsset, updateDocumentAsset, projects, funds,
} from '../mock/data';
import { useDrawerFocus } from './useDrawerFocus';

// 受控文件管理（2026-12-15）
//
// 用户端 #doc 只读这里维护的文件；项目详情与基金文件都直接引用同一条记录。
// 文件本体在生产由对象存储承载；原型维护可读正文、事实表与投放位置。

const OWNER_KIND_LABEL = { project: '项目材料', fund: '基金文件' };
const MATERIAL_LABEL = {
  bp: '商业计划书 · BP',
  minutes: '会议纪要',
  finance: '财务资料',
  research: 'HighBlock 研究报告',
  kfs: '产品资料概要（KFS）',
  ppm: '要约备忘录（PPM）',
  other: '其他文件',
};
const MATERIAL_OPTIONS = {
  project: ['bp', 'minutes', 'finance', 'research', 'other'],
  fund: ['kfs', 'ppm', 'other'],
};
const today = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

function emptyForm(kind = 'project') {
  const ownerKind = kind;
  return {
    id: '',
    ownerKind,
    ownerId: '',
    materialType: MATERIAL_OPTIONS[ownerKind][0],
    title: '',
    subtitle: '',
    docNo: '',
    pages: '10',
    sizeMb: '1',
    updatedAt: today(),
    facts: [{ label: '', value: '' }],
    sections: [{ h: '', p: '' }],
  };
}

function toForm(asset) {
  return {
    id: asset.id,
    ownerKind: asset.ownerKind || 'project',
    ownerId: asset.ownerId || '',
    materialType: asset.materialType || MATERIAL_OPTIONS[asset.ownerKind || 'project'][0],
    title: asset.title || '',
    subtitle: asset.subtitle || '',
    docNo: asset.docNo || '',
    pages: String(asset.pages ?? ''),
    sizeMb: String(asset.sizeMb ?? ''),
    updatedAt: asset.updatedAt || today(),
    facts: (Array.isArray(asset.facts) && asset.facts.length ? asset.facts : [{ label: '', value: '' }]).map(f => ({ label: f.label || '', value: f.value || '' })),
    sections: (Array.isArray(asset.sections) && asset.sections.length ? asset.sections : [{ h: '', p: '' }]).map(s => ({ h: s.h || '', p: s.p || '' })),
  };
}

export default function AdminDocuments({ admin }) {
  const [tick, setTick] = useState(0);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  const operator = admin?.name || '运营后台';
  const drawerOpen = !!form;
  const closeForm = () => setForm(null);
  const drawerRef = useDrawerFocus(drawerOpen, closeForm);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [drawerOpen]);

  const rows = documentAssets.slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setListField = (listKey, idx, key, v) => setForm(f => {
    const list = f[listKey].slice();
    list[idx] = { ...list[idx], [key]: v };
    return { ...f, [listKey]: list };
  });
  const addListRow = (listKey, row) => setForm(f => ({ ...f, [listKey]: [...f[listKey], row] }));
  const removeListRow = (listKey, idx) => setForm(f => ({ ...f, [listKey]: f[listKey].filter((_, i) => i !== idx) }));

  const save = () => {
    if (!form) return;
    const payload = {
      ...form,
      pages: Number(form.pages),
      sizeMb: Number(form.sizeMb),
      facts: form.facts.filter(f => f.label.trim() || f.value.trim()),
      sections: form.sections.filter(s => s.h.trim() || s.p.trim()),
    };
    const res = form.id
      ? updateDocumentAsset(form.id, payload, { operator })
      : createDocumentAsset(payload, { operator });
    if (!res.ok) { setMsg(res.error); return; }
    setMsg(form.id ? '受控文件已更新' : '受控文件已创建');
    setTick(t => t + 1);
    setForm(null);
  };

  const ownerLabel = (asset) => {
    if (asset.ownerKind === 'project') {
      const p = projects.find(x => x.id === asset.ownerId);
      return `项目 · ${p?.title || asset.ownerId}`;
    }
    const f = funds.find(x => x.id === asset.ownerId);
    return `基金 · ${f?.name || asset.ownerId}`;
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <h1>受控文件</h1>
        <div className="admin-page-header-actions">
          <span className="admin-header-summary">共 {rows.length} 份 · App 内阅读 · PI 门控 · 不提供下载</span>
          <button className="btn btn-md btn-primary" onClick={() => { setMsg(''); setForm(emptyForm()); }}>
            <Plus size={15} /> 新建受控文件
          </button>
        </div>
      </div>

      <p className="admin-form-hint" style={{ marginBottom: 12 }}>
        项目材料与基金文件都在这里维护；同一「归属对象 + 材料类型」只允许一份文件。投放后，已认证 PI 在项目详情 / 基金详情直接可见并打开阅读。
      </p>
      {msg ? <p className="admin-form-hint" style={{ marginBottom: 8 }}>{msg}</p> : null}

      <div className="admin-table">
        <div className="admin-table-header">
          <span>文件</span>
          <span>归属</span>
          <span>类型</span>
          <span>文件编号</span>
          <span>页数 / 大小</span>
          <span>更新日期</span>
          <span>操作</span>
        </div>
        {rows.length === 0 ? (
          <div className="admin-table-row"><span className="admin-table-empty">暂无受控文件</span></div>
        ) : rows.map((a) => (
          <div
            key={a.id}
            className="admin-table-row"
            role="button"
            tabIndex={0}
            style={{ cursor: 'pointer' }}
            onClick={() => { setMsg(''); setForm(toForm(a)); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setMsg(''); setForm(toForm(a)); } }}
          >
            <span><FileText size={14} style={{ verticalAlign: '-2px', marginRight: 6 }} />{a.title}</span>
            <span>{ownerLabel(a)}</span>
            <span>{MATERIAL_LABEL[a.materialType] || a.materialType}</span>
            <span className="mono">{a.docNo}</span>
            <span>{a.pages} 页 · {a.sizeMb} MB</span>
            <span>{a.updatedAt}</span>
            <span>
              <button className="btn btn-sm btn-outline" onClick={(e) => { e.stopPropagation(); setMsg(''); setForm(toForm(a)); }}>编辑</button>
            </span>
          </div>
        ))}
      </div>

      {drawerOpen && form ? (
        <>
          <div className="admin-drawer-mask" onClick={closeForm} />
          <div className="admin-drawer admin-drawer--wide" ref={drawerRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={form.id ? `编辑受控文件 ${form.title}` : '新建受控文件'}>
            <div className="admin-drawer-head">
              <h3 className="admin-drawer-title"><FileText size={15} /> {form.id ? `编辑受控文件 · ${form.id}` : '新建受控文件'}</h3>
              <button className="btn-icon" title="关闭" onClick={closeForm}><X size={18} /></button>
            </div>
            <div className="admin-drawer-body">
              {msg ? <p className="admin-form-hint" style={{ color: 'var(--danger)' }}>{msg}</p> : null}

              <div className="card">
                <div className="card-title">投放位置</div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">归属类型</label>
                    <select
                      className="form-input"
                      value={form.ownerKind}
                      onChange={(e) => setForm(f => ({ ...f, ownerKind: e.target.value, ownerId: '', materialType: MATERIAL_OPTIONS[e.target.value][0] }))}
                    >
                      <option value="project">项目材料</option>
                      <option value="fund">基金文件</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">归属对象</label>
                    <select className="form-input" value={form.ownerId} onChange={(e) => set('ownerId', e.target.value)}>
                      <option value="">请选择</option>
                      {(form.ownerKind === 'project' ? projects : funds).map(o => (
                        <option key={o.id} value={o.id}>{o.title || o.name}（{o.id}）</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">材料 / 文件类型</label>
                    <select className="form-input" value={form.materialType} onChange={(e) => set('materialType', e.target.value)}>
                      {MATERIAL_OPTIONS[form.ownerKind].map(t => (
                        <option key={t} value={t}>{MATERIAL_LABEL[t] || t}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="admin-form-hint">基金产品抽屉的「发售文件」会读取这里同归属、同类型的文档。</p>
              </div>

              <div className="card">
                <div className="card-title">文件信息</div>
                <div className="form-group">
                  <label className="form-label">标题</label>
                  <input className="form-input" value={form.title} onChange={(e) => set('title', e.target.value)} />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">副标题</label>
                    <input className="form-input" value={form.subtitle} onChange={(e) => set('subtitle', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">文件编号</label>
                    <input className="form-input" value={form.docNo} onChange={(e) => set('docNo', e.target.value)} placeholder="例如：HB-P1-FIN-2026-11" />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">页数</label>
                    <input className="form-input" type="number" min="1" value={form.pages} onChange={(e) => set('pages', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">大小（MB）</label>
                    <input className="form-input" type="number" step="0.1" min="0.1" value={form.sizeMb} onChange={(e) => set('sizeMb', e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">更新日期</label>
                    <input className="form-input" type="date" value={form.updatedAt} onChange={(e) => set('updatedAt', e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>事实表</span>
                  <button className="btn btn-sm btn-outline" onClick={() => addListRow('facts', { label: '', value: '' })}><Plus size={13} /> 添加一行</button>
                </div>
                {form.facts.map((f, i) => (
                  <div className="form-row" key={i} style={{ alignItems: 'flex-end' }}>
                    <div className="form-group">
                      <label className="form-label">标签</label>
                      <input className="form-input" value={f.label} onChange={(e) => setListField('facts', i, 'label', e.target.value)} />
                    </div>
                    <div className="form-group">
                      <label className="form-label">值</label>
                      <input className="form-input" value={f.value} onChange={(e) => setListField('facts', i, 'value', e.target.value)} />
                    </div>
                    <button className="btn-icon" title="删除该行" onClick={() => removeListRow('facts', i)}><Trash2 size={15} /></button>
                  </div>
                ))}
              </div>

              <div className="card">
                <div className="card-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span>正文章节</span>
                  <button className="btn btn-sm btn-outline" onClick={() => addListRow('sections', { h: '', p: '' })}><Plus size={13} /> 添加章节</button>
                </div>
                {form.sections.map((s, i) => (
                  <div className="card kyc-review-block" key={i} style={{ marginBottom: 10 }}>
                    <div className="form-row" style={{ alignItems: 'flex-end' }}>
                      <div className="form-group" style={{ flex: 1 }}>
                        <label className="form-label">章节标题</label>
                        <input className="form-input" value={s.h} onChange={(e) => setListField('sections', i, 'h', e.target.value)} />
                      </div>
                      <button className="btn-icon" title="删除该章节" onClick={() => removeListRow('sections', i)}><Trash2 size={15} /></button>
                    </div>
                    <div className="form-group">
                      <label className="form-label">段落正文</label>
                      <textarea className="form-input" rows={4} value={s.p} onChange={(e) => setListField('sections', i, 'p', e.target.value)} />
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button className="btn btn-md btn-secondary" onClick={closeForm}>取消</button>
                <button className="btn btn-md btn-primary" onClick={save}>{form.id ? '保存修改' : '创建受控文件'}</button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
