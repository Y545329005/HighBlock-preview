import { useState } from 'react';
import { ArrowLeft, FileText, ClipboardList } from 'lucide-react';
import { companyPolicies, platformBrand } from '../mock/data';
import { useLang } from '../i18n';
import { providerName } from '../mock/services';
import AgreementModal from '../components/AgreementModal';
import { HbList, HbRow } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 公司政策文件 → 协议中心映射（2026-09-15 · 对齐协议签署实践：协议文档可点开阅读全文）
// 2026-10-19：cp1/cp2 接入抽屉正文（company-profile / license-info），全量可读——应用市场审核要求
const POLICY_AGREEMENT_MAP = {
  cp1: 'company-profile',
  cp2: 'license-info',
  cp3: 'privacy-policy',
  cp4: 'user-agreement',
  cp5: 'risk-disclosure',
};

// 关于（2026-12-02 按新基座重排）：这一页只回答三件事——
// 1) 这是谁、凭什么可信：品牌主体 + 牌照，直接可读，不藏在文档后面；
// 2) 我与它的法律约定：四份正式文本（个人信息清单是隐私政策的附件，排最后）；
// 3) 我装的是哪个版本：页尾一行。
//
// 旧版把公司简介、牌照资料和三份法律文本混在同一张「公司政策文件」表里，下面又用
// 「监管信息」盒子把牌照讲第二遍——公司简介不是政策，牌照也不是政策，读者看不出
// 哪些是自己必须读的合规文本。现在按「读者的问题」分两组，牌照只在顶部说一次
// （可核对的编号 + 受规管活动），全文仍可点开「牌照及监管资料」。
const LEGAL_DOC_IDS = ['cp4', 'cp5', 'cp3'];
const COMPANY_DOC_IDS = ['cp1', 'cp2'];

export default function About({ navigate, goBack, setToast }) {
  const { t, lang } = useLang();
  const [viewingDoc, setViewingDoc] = useState(null);

  const docRow = (id) => {
    const policy = companyPolicies.find((p) => p.id === id);
    if (!policy) return null;
    const agreementId = POLICY_AGREEMENT_MAP[id];
    return (
      <HbRow
        key={id}
        icon={<FileText size={16} aria-hidden="true" />}
        label={t(policy.title)}
        chevron
        onClick={() => {
          if (agreementId) setViewingDoc(agreementId);
          else setToast(t('文档预览即将开放'));
        }}
      />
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
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>{t('关于')}</h1>
            </div>
          </div>
        </div>

        <div className="hb-body">
          {/* 品牌与牌照：一句话可核对的事实。不放占位图标，也不套卡片——
              「关于」回答的是「这是谁」，名字加编号比一个通用大楼图标有信息量。 */}
          <div className="hb-brand">
            <strong className="hb-brand-name">{platformBrand.nameZh}</strong>
            <p className="hb-brand-sub">{platformBrand.nameFullZh}</p>
            <p className="hb-brand-license">
              {t(platformBrand.licenseType)} · <span className="hb-nowrap">SFC NO. {platformBrand.licenseNo}</span>
            </p>
            <p className="hb-brand-desc">{t(platformBrand.licenseDesc)}</p>
            {/* 托管主体（2026-12-04）：证券服务与数字资产托管是两个主体，必须分开写。
                托管方牌照信息待法务确认，此处只写提供方，不写「持牌托管」。 */}
            <p className="hb-brand-custody">
              {t('数字资产托管：{entity}').replace('{entity}', providerName(lang))}
            </p>
          </div>

          <h2 className="hb-group-title">{t('法律文件')}</h2>
          <HbList plain>
            {LEGAL_DOC_IDS.map(docRow)}
            <HbRow
              icon={<ClipboardList size={16} aria-hidden="true" />}
              label={t('个人信息收集清单')}
              chevron
              onClick={() => navigate('#privacy-list')}
            />
          </HbList>

          <h2 className="hb-group-title">{t('关于我们')}</h2>
          <HbList plain>{COMPANY_DOC_IDS.map(docRow)}</HbList>

          {/* 版本归「设定」页尾（2026-12-02）：这一页讲公司与法律，不负责「这个 App 装在哪」；
              版权留在这里，因为它属于公司身份。 */}
          <div className="hb-version">
            <span>© {new Date().getFullYear()} {platformBrand.nameFullZh}</span>
          </div>
        </div>
      </div>

      {viewingDoc ? <AgreementModal agreementId={viewingDoc} onClose={() => setViewingDoc(null)} /> : null}
    </div>
  );
}
