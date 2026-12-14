import { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import DocViewport from '../components/DocViewport';
import { PiPageLock } from '../components/PiLock';
import {
  getDocumentAsset, getPiStatusForUser, logDocumentView, currentUser,
  PI_STATUS, KYC_STATUS, platformBrand,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

/* ─────────────────────────────────────────────────────────────
   受控文件阅读页（2026-12-14）
   · 项目材料 / 基金文件只在 App 内打开，不提供下载与外部跳转；
   · PI 层文件在页内做门控（路由层不重定向，保住文件上下文）；
   · 账户自有凭证（结单 / 回单 / 确认单）不走此页，仍为原单据页 + 下载。
   生产口径：后端按身份下发短时签名 URL，按页出图；本页只负责门控与展示壳。
   ───────────────────────────────────────────────────────────── */

const WATERMARK_ROWS = 36;

function Watermark({ text }) {
  if (!text) return null;
  return (
    <div className="hb-watermark" aria-hidden="true">
      {Array.from({ length: WATERMARK_ROWS }).map((_, i) => (
        <span key={i}>{text}</span>
      ))}
    </div>
  );
}

export default function DocumentReader({ assetId, navigate, goBack, isLoggedIn = false }) {
  const { t } = useLang();
  const asset = getDocumentAsset(assetId);
  const piOk = isLoggedIn
    && currentUser?.kyc_status === KYC_STATUS.APPROVED
    && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  // 保守门控：除明确 public 外一律按 PI 处理。新增更低层级（kyc/login）前先补分态，
  // 避免「字段写了但页面没判」把文件放出去。
  const piLocked = Boolean(asset) && asset.accessLevel !== 'public' && !piOk;

  // 访问留痕：只在真正展示文件时写；同一会话同一文件由 pi-view 内部去重。
  useEffect(() => {
    if (asset && !piLocked) logDocumentView(asset);
  }, [asset?.id, piLocked]);

  if (!asset) {
    return (
      <div className="hb-app doc-reader">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('文件')}
              </h1>
            </div>
          </div>
          <p className="hb-meta-line">{t('文件不存在或不可查看。')}</p>
          <HbButton variant="outline" onClick={() => navigate('#projects')}>{t('返回项目')}</HbButton>
        </div>
      </div>
    );
  }

  if (piLocked) {
    return (
      <div className="hb-app doc-reader">
        <div className="hb-page">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('文件')}
              </h1>
            </div>
          </div>
          <PiPageLock navigate={navigate} isLoggedIn={isLoggedIn} />
        </div>
      </div>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const watermark = `${currentUser?.email || currentUser?.id || ''} · ${today} · ${asset.docNo}`;

  return (
    <div className="hb-app doc-reader">
      <Watermark text={watermark} />
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
                <ArrowLeft size={20} />
              </button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>
                {t('文件')}
              </h1>
            </div>
            <span className="hb-small hb-detailbar-end">{asset.updatedAt}</span>
          </div>
        </div>

        <div className="hb-body">
          <p className="doc-reader-meta">
            {`${asset.pages} ${t('页')} · ${asset.sizeMb} MB · ${t('更新于')} ${asset.updatedAt}`}
          </p>

          <DocViewport>
            <article className="doc-sheet">
              <header className="doc-head">
                <div>
                  <div className="doc-brand">{platformBrand.nameZh}</div>
                  <div className="doc-title">{asset.title}</div>
                </div>
                <div className="doc-meta">
                  <span>{t('文件编号')} {asset.docNo}</span>
                  <span>{asset.updatedAt}</span>
                </div>
              </header>

              <div className="doc-client">
                <div><span>{t('客户名称')}</span><b>{t(currentUser?.name || '')}</b></div>
                <div><span>{t('客户 UID')}</span><b>{String(currentUser?.id || '').toUpperCase()}</b></div>
              </div>

              <p className="doc-decl">{asset.subtitle}</p>

              {asset.facts?.length ? (
                <div className="doc-table-wrap">
                  <table className="doc-table doc-table-kv">
                    <tbody>
                      {asset.facts.map((f) => (
                        <tr key={f.label}>
                          <th>{f.label}</th>
                          <td>{f.value}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {asset.sections?.map((s, i) => (
                <section key={i} className="doc-reader-section">
                  <h2>{s.h}</h2>
                  <p>{s.p}</p>
                </section>
              ))}

              <p className="doc-legal">
                {t('本文件仅向已确认的专业投资者提供，具体条款以正式签署文件为准。')}
              </p>
              <footer className="doc-foot">
                <span>
                  {platformBrand.nameFullZh} · <span className="doc-nowrap">{t(platformBrand.licenseType)}</span> · {t('中央编号')} {platformBrand.licenseNo}
                </span>
              </footer>
            </article>
          </DocViewport>
        </div>
      </div>
    </div>
  );
}
