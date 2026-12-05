import { ArrowLeft } from 'lucide-react';
import { getEntitySummary, formatExactAmount } from '../mock/data';
import { useLang } from '../i18n';
import { HbPill } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 多主体账户（2026-12-05）
//
// 只读合并视图：回答「我名下一共有几个主体、各自有多少」，不回答「怎么切换」。
// 业务不开展阶段不做权限模型与主体间划转——页面上明确写「由客户经理开通与维护」，
// 把「为什么我不能点」挡在门外。数字不并入资产页总资产。
const TYPE_LABEL = {
  personal: '个人',
  bvi: 'BVI 公司',
  trust: '家族信托',
};

export default function Entities({ goBack }) {
  const { t } = useLang();
  const summary = getEntitySummary();

  return (
    <div className="hb-app">
      <div className="hb-detailbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#profile')}>
          <ArrowLeft size={20} />
        </button>
        <span className="hb-detailbar-title">{t('多主体账户')}</span>
      </div>

      <div className="hb-page">
        <section className="hb-wl-hero">
          <span className="hb-wl-hero-k">{t('合并资产（折合 HKD）')}</span>
          <strong className="hb-wl-hero-v">{formatExactAmount(summary.totalHKD)}</strong>
          <div className="hb-wl-hero-split">
            <span>{t('主体数量')} <em>{summary.rows.length}</em></span>
            <span>{t('只读合并视图')}</span>
          </div>
        </section>

        {summary.rows.map((e) => (
          <div className="hb-entity" key={e.id}>
            <div className="hb-entity-head">
              <div>
                <strong className="hb-entity-name">{e.name}</strong>
                <span className="hb-entity-note">{e.note || ''}</span>
              </div>
              <HbPill tone={e.type === 'personal' ? 'gold' : 'plain'}>{t(TYPE_LABEL[e.type] || '其他')}</HbPill>
            </div>
            <div className="hb-entity-total">{formatExactAmount(e.totalHKD)}</div>
            <div className="hb-entity-split">
              <span>{t('现金')} <em>{formatExactAmount(e.cashHKD || 0)}</em></span>
              <span>{t('基金')} <em>{formatExactAmount(e.fundHKD || 0)}</em></span>
              <span>{t('项目')} <em>{formatExactAmount(e.projectHKD || 0)}</em></span>
            </div>
          </div>
        ))}

        <p className="hb-small" style={{ marginTop: 'var(--hb-s5)' }}>
          {t('机构账户（BVI、家族信托）由客户经理开通与维护，此处仅作合并展示；主体之间的资金划转与权限设置请联系客户经理。')}
        </p>
      </div>
    </div>
  );
}
