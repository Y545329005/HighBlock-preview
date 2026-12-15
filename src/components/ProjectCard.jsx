import { useState } from 'react';
import { Star } from 'lucide-react';
import {
  projectTitle,
  projectLogos,
  projectStatusOf,
  isProjectFavorite,
  toggleProjectFavorite,
  getActiveProjectOrder,
  getProjectOfferingProgress,
  getProjectPortfolio,
  getPiStatusForUser,
  PI_STATUS,
  currentUser,
} from '../mock/data';
import { useLang } from '../i18n';
import { HbCover } from '../ui/components';

// 项目卡（2026-12-02 · 对齐附件 HTML 的卡片结构）
//
// 版式照附件四层：顶行（状态 / HIGHBLOCK）→ 品牌字标 → 大标题 → 底行（赛道代码 + 赛道示意），
// 封面下再一行「项目名 + 赛道 · 已结束 + 星标」。上一版只有封面标题 + 一行赛道，
// 顶边是空的，同一排里有的卡有角标、有的没有，看着散。
//
// 状态分两层：封面左上角讲档案时态（可认购 / 额度已满 / 已结束），
// 卡下那行讲「我跟这条的关系」（已持有 / 已认购），两者不互相顶位（2026-12-06）。
//
// 整卡可点（沿用路演列表的语言），星标是同级按钮：点它只切换关注，不进详情。
export const SECTOR_CODES = {
  AI: 'ARTIFICIAL INTELLIGENCE',
  互联网: 'INTERNET',
  航空航天: 'AEROSPACE',
  机器人: 'ROBOTICS',
  先进制造: 'INDUSTRIAL',
  芯片与算力: 'COMPUTING',
  电子与材料: 'MATERIALS',
  新能源: 'ENERGY',
  交易与金融: 'FINANCE',
  医疗健康: 'HEALTHCARE',
  企业服务: 'ENTERPRISE',
  其他: 'PROJECT ARCHIVE',
};

// 字标是横排 wordmark 的（p3 字節跳動 146×38、p10 匯川技術 781×134…）：方形章会把字压成一条，
// 按图片实际比例换宽章。附件用 id 白名单只标了 p10/p82，p3 照样糊——这里改成按比例判定。

export default function ProjectCard({ project, wide = false, navigate, setToast, onToggle, isLoggedIn = true }) {
  const { t, lang } = useLang();
  const name = projectTitle(project, lang);

  // 卡下只讲「我跟这条的关系」（2026-12-06）：有持仓写「已持有」，有进行中的认购写「已认购」。
  // 旧的「已提交咨询」读的是问卷单据（subscriptions），而前端唯一的问卷入口已退役，
  // 登记意向 / 提交问题都不写它——继续留着只会对种子数据亮，用户操作永远不亮。
  // 多用户化：关系只认当前投资人自己的数据；游客不读（模块单例里躺着 u1 的记录）。
  const myHolding = isLoggedIn
    ? getProjectPortfolio(currentUser.id).rows.some((h) => h.projectId === project.id)
    : false;
  const myOrder = isLoggedIn && !myHolding
    ? getActiveProjectOrder(project.id, currentUser.id)
    : null;
  const relation = myHolding ? t('已持有') : myOrder ? t('已认购') : '';
  // 星标状态存组件内：toggle 改的是模块数组，React 不会因此重渲染，
  // 不回写 state 的话点完星标还是空心（2026-12-02）。
  // 游客态（2026-12-02）：未登录不读收藏态——模块单例里躺着 u1 的星标，
  // 不拦截会让游客看到别人的收藏。
  const [saved, setSaved] = useState(() => isLoggedIn && isProjectFavorite(project.id));

  const logo = projectLogos[project.id];
  const [wideLogo, setWideLogo] = useState(false);
  const code = SECTOR_CODES[project.sector] || 'PROJECT ARCHIVE';
  // 状态位只讲「这档现在能不能动」：可认购 / 额度已满 / 已结束（2026-12-05）。
  // 2026-12-06 内容分级：只有已确认 PI 才显示「可认购 / 额度已满」——
  // 对未确认身份的访客，这两个词本身就是招揽信号。公开层统一写「研究档案」。
  const status = projectStatusOf(project.id);
  const piOk = isLoggedIn && getPiStatusForUser(currentUser.id) === PI_STATUS.APPROVED;
  // 认购进度（2026-12-10）：只在售 offering + 当前有效 PI 才显示；非 PI 不渲染任何交易层信号。
  const progress = piOk ? getProjectOfferingProgress(project.id) : null;

  const open = () => navigate(`#project/${project.id}`);

  const toggle = (ev) => {
    // 星标在整卡内：点击必须停在这里，否则会顺带打开详情
    ev.stopPropagation();
    const next = toggleProjectFavorite(project.id);
    setSaved(next);
    setToast?.(next ? t('已加入关注') : t('已取消关注'));
    // 关注页需要据此重算列表（取消后那张卡要当场消失）
    onToggle?.(next);
  };

  return (
    <article
      className={`hb-wallcard${wide ? ' hb-wallcard--wide' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={name}
      onClick={open}
      onKeyDown={(ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          open();
        }
      }}
    >
      <div className="hb-wallcard-media">
        <HbCover
          small
          image={project.coverImage || undefined}
          // 左上角状态跟 offering 走：可认购（金）/ 额度已满（橙）/ 已结束（灰白）。
          // 非 PI：只写「研究档案」，不出现任何可认购信号。
          eyebrow={(
            <span className={`hb-cover-status hb-cover-status--${piOk ? status : 'ended'}`}>
              {piOk
                ? (status === 'open' ? t('可认购') : status === 'wait' ? t('额度已满') : t('已结束'))
                : t('研究档案')}
            </span>
          )}
          topRight={project.coverIsSector ? <small className="hb-cover-note">{t('赛道示意')}</small> : null}
          name={name}
          foot={<span>{code}</span>}
        />
        {progress ? (
          // 2026-12-14 圆环改直线：封面底部整宽槽（深衬底 + 白轨 + 深底专用绿），
          // 百分比文字挪到卡下 meta 行，槽本身 aria-hidden 避免读屏读两遍。
          <span className="hb-coverprog" aria-hidden="true">
            <span className="hb-coverprog-track">
              <span className="hb-coverprog-fill" style={{ width: `${progress.pct}%` }} />
            </span>
          </span>
        ) : null}
        {logo ? (
          <span className={`hb-brandchip${wideLogo ? ' hb-brandchip--word' : ''}`} aria-hidden="true">
            <img
              src={logo}
              alt=""
              loading="lazy"
              decoding="async"
              onLoad={(ev) => {
                const { naturalWidth: w, naturalHeight: h } = ev.currentTarget;
                // 横幅字标（宽高比 > 1.9）换宽章；方章只装得下 mark
                if (w && h && w / h > 1.9) setWideLogo(true);
              }}
            />
          </span>
        ) : null}
      </div>

      <div className="hb-wallcard-label">
        <span className="hb-wallcard-text">
          <span className="hb-wallcard-name">{name}</span>
          <span className="hb-wallcard-meta">
            <span className="hb-wallcard-sector">{t(project.sector)}</span>
            {/* 卡下只讲「我跟这条的关系」；项目状态已经在封面上，不再重复。
                2026-12-07：金色只染关系这一截（is-mine 在 state 上），
                不要把整行 meta 染金——否则赛道也会跟着变色。
                2026-12-14：追加认购进度（圆环改直线后，百分比文字落在这里）。 */}
            {relation ? (
              <>
                {' · '}
                <span className="hb-wallcard-state is-mine">{relation}</span>
              </>
            ) : null}
            {progress ? (
              <>
                {' · '}
                <span className="hb-wallcard-pct">{t('已认购')} {progress.pct}%</span>
              </>
            ) : null}
          </span>
        </span>
        <button
          type="button"
          className={`hb-save${saved ? ' is-on' : ''}`}
          aria-pressed={saved}
          aria-label={saved ? t('取消关注') : t('关注项目')}
          disabled={!isLoggedIn}
          onClick={toggle}
          onKeyDown={(ev) => {
            // 只挡住冒泡（否则整卡的 Enter 会打开详情）；激活仍交给原生 click，
            // 在 keydown 里手动 toggle 会和原生 click 叠成两次切换。
            if (ev.key === 'Enter' || ev.key === ' ') ev.stopPropagation();
          }}
        >
          <Star size={16} strokeWidth={1.9} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
