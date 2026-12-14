import { contentText } from '../mock/data';
import { INSIGHTS } from '../mock/insights';
import { useLang } from '../i18n';
import { HbNote } from '../ui/components';

// 研究段列表（2026-12-05；2026-12-14 从整页拆成「段」）
//
// 探索把四段合成一条滚动（DiscoverFeed），页头与页签由外层统一渲染，这里只负责内容：
// 注记 + 观点卡。只保留人工撰写的观点（正文在 mock/insights.js）——赛道简报原由 72 份档案
// 实时聚合，与赛道详情重复，已于 12-05 下线。
//
// 列表卡只给一个主赛道：两个赛道并列没有主次，「其他」也不适合当主赛道。
const primarySector = (n) => (n.sectors || []).find((s) => s !== '其他') || (n.sectors || [])[0];

export default function InsightsFeed({ navigate }) {
  const { t, lang } = useLang();

  return (
    <>
      <HbNote sub={t('由投研团队撰写并经合规审阅；仅供一般参考，不构成投资建议或任何产品的要约、招揽。')}>
        {t('研究内容')}
      </HbNote>

      <div className="hb-ins-list" style={{ marginTop: 'var(--hb-s4)' }}>
        {INSIGHTS.map((n) => (
          <button
            key={n.id}
            type="button"
            className="hb-ins-card"
            onClick={() => navigate(`#insight/${n.id}`)}
          >
            <span className="hb-ins-title">{contentText(n.title, lang)}</span>
            <span className="hb-ins-date">{n.date}</span>
            <span className="hb-ins-sum">{contentText(n.summary, lang)}</span>
            <span className="hb-ins-meta">
              {primarySector(n) ? (
                <span className="hb-ins-sector">{t(primarySector(n))}</span>
              ) : null}
              <span className="hb-ins-read">{t('阅读')} <i>›</i></span>
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
