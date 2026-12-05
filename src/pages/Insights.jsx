import { contentText } from '../mock/data';
import { INSIGHTS } from '../mock/insights';
import { useLang } from '../i18n';
import DiscoverHeader from '../components/DiscoverHeader';
import { HbNote } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

// 研究（2026-12-05）
//
// 探索的第三段，只保留人工撰写的观点（正文在 mock/insights.js）。
// 赛道简报原由 72 份档案实时聚合，2026-12-05 下线：项目数 / 地区 / 阶段
// 在赛道地图与赛道详情已经各有一份，简报只是同一事实的第三种排版，
// 且它让「研究」这一段的分类筹码只在一个分类有内容时显得多余。
//
// 为什么不做「新闻流」：没有日更的内容团队，泛市场资讯上线两周就会空。
// 列表卡只给一个主赛道：两个赛道并列没有主次，「其他」也不适合当主赛道。
const primarySector = (n) => (n.sectors || []).find((s) => s !== '其他') || (n.sectors || [])[0];

export default function Insights({ navigate, isLoggedIn = true }) {
  const { t, lang } = useLang();

  return (
    <div className="hb-app">
      <div className="hb-page">
        <DiscoverHeader
          navigate={navigate}
          current="insights"
          count={INSIGHTS.length}
          countLabel={t('篇研究')}
          isLoggedIn={isLoggedIn}
        />

        <div className="hb-body">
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
        </div>
      </div>
    </div>
  );
}
