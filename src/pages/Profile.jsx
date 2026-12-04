import { useState } from 'react';
import { Shield, Settings, BadgeCheck, Info, Copy, User, LogOut, Gauge, HelpCircle, UserPlus, ArrowLeft, Mail } from 'lucide-react';
import {
  currentUser, KYC_STATUS, PI_STATUS, getPiStatusForUser,
  getFavoriteProjects, getViewedProjects, getMyRegistrations, getCompareProjects, getInvestorNo,
  getRiskAssessment,
} from '../mock/data';
import AccountManager from '../components/AccountManager';
import { maskEmail, copyText } from '../lib';
import { useLang } from '../i18n';
import { HbList, HbRow, HbSheet, HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 我的（2026-12-01 按稿重做）：一级导航第三格。
// 2026-12-02 竞品吸收：① KYC/PI 状态从徽章簇收进账户列表行（行尾状态文字，状态即入口）；
// ② 邮箱默认打码（截图/共享屏幕不外泄，设置页仍显示原文）；③ 投资者编号进身份区 + 一键复制
// （getInvestorNo 对任意用户都有，不再锁在 PI 认证之后）；④ 版本号入口已收敛到设置页。
// 2026-12-02 标注改版：⑤ 默认头像（所有用户一致，不带姓名首字）⑥ 移除真实姓名，邮箱升为主字段
// ⑦ 身份区编号标签改 UID ⑧ 菜单行不留解释性文案 ⑨ 退出登录标红。
//
// 版式：身份区（默认头像 + 打码邮箱 + UID）→ 专属客户经理 → 账户菜单（含两行认证状态）→ 退出。
//
// 未迁移的部分：AccountManager 是共用组件（项目详情也在用），本轮只在其外层补
// .hb-app 作用域下的样式覆盖，不动组件本身——项目详情迁完再统一收口。

export default function Profile({ navigate, goBack, setIsLoggedIn, setToast, isLoggedIn = true }) {
  const { t, lang } = useLang();
  // 个人信息弹层（2026-12-04 晚）：姓名 / 完整电邮原本在设定页，设定只留可改项后归到这里。
  // 页面身份区仍是打码邮箱，完整值只在用户主动点开时出现（截图纪律不变）。
  const [infoOpen, setInfoOpen] = useState(false);
  // 退出登录二次确认（2026-12-02）：这一行紧挨着页面底边，误触的代价是整段未读/未读状态
  // 与浏览位置都要重来。确认只回答「确定离开吗」，不做红色警告页——退出本身可逆。
  const [confirmLogout, setConfirmLogout] = useState(false);
  // 游客版「我的」（2026-12-02 拍板：未登录也能看到入口页，动作层再拦）。
  // currentUser 是模块级单例（默认 u1），任何局部条件渲染都会漏出别人的邮箱与认证状态，
  // 因此整页 early return，游客分支不读 currentUser 的任何字段。

  // 顶栏（2026-12-04 晚）：「我的」从底栏格降为探索页头头像的二级页，与设定 / 帮助同一套
  // 「← 返回 + 页面标题」；底栏由 App 的 TOP_LEVEL_PAGES 统一隐藏。
  const backBar = (
    <div className="hb-sticky">
      <div className="hb-detailbar" style={{ padding: '0 0 10px' }}>
        <div className="hb-titlegroup">
          <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
            <ArrowLeft size={20} />
          </button>
          <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>{t('我的')}</h1>
        </div>
      </div>
    </div>
  );

  if (!isLoggedIn) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          {backBar}
          <header className="hb-profile">
            <div className="hb-avatar" aria-hidden="true">
              <User size={26} strokeWidth={1.6} />
            </div>
            <div className="hb-profile-id">
              <h1 className="hb-profile-email">{t('欢迎使用 HKBTC')}</h1>
              <p className="hb-guest-sub">{t('开启专属投研与咨询')}</p>
            </div>
          </header>

          <div className="hb-guest-cta">
            <a href="#register" className="hb-guest-btn is-primary">{t('注册')}</a>
            <a href="#login" className="hb-guest-btn">{t('登录')}</a>
          </div>

          <HbList plain>
            <HbRow
              icon={<Info size={16} aria-hidden="true" />}
              label={t('关于 HKBTC')}
              chevron
              onClick={() => navigate('#about')}
              ariaLabel={t('关于 HKBTC')}
            />
            <HbRow
              icon={<Settings size={16} aria-hidden="true" />}
              label={t('设定')}
              chevron
              onClick={() => navigate('#settings')}
              ariaLabel={t('设定')}
            />
          </HbList>
        </div>
      </div>
    );
  }

  // 投资者编号 + 复制：编号与门控无关（getInvestorNo 按 userId 派生），是客服定位账户的对客编号。
  // 复制走 lib.copyText（execCommand 优先 + clipboard 兜底），反馈用全局 toast。
  // 金刚区四格（2026-12-02）：数字全部来自真实数据层，且每格都有列表落点。
  // 英文四格用单字标签（2026-12-02 反馈）：Saved projects / Browsing history 在 1/4 格里
  // 折成两行，四格高度不齐；短标签只给英文用，中文四字本来就放得下，不改。
  const statCounts = [
    { key: 'favorites', label: t('关注项目'), short: t('关注'), hash: '#favorites', count: getFavoriteProjects().length },
    { key: 'history', label: t('浏览记录'), short: t('浏览'), hash: '#history', count: getViewedProjects().length },
    { key: 'my-events', label: t('我的路演'), short: t('路演'), hash: '#my-events', count: getMyRegistrations().length },
    { key: 'compare', label: t('项目对比'), short: t('对比'), hash: '#compare', count: getCompareProjects().length },
  ];

  const investorNo = getInvestorNo(currentUser.id);
  const handleCopyInvestorNo = () => {
    copyText(investorNo);
    setToast(t('已复制'));
  };

  // KYC / PI 状态映射与门控同源（getPiStatusForUser 含过期派生）。行尾状态词 tone：
  // 未认证 muted（默认灰）/ 审核中 gold / 待补件·未通过·已过期 warn / 已认证 深色。
  // target=null（已认证）→ 列表行降为静态行，无箭头不可点——可点性由真实动作决定。
  const kycMeta = {
    [KYC_STATUS.APPROVED]: { label: '已认证', tone: 'ok', target: null },
    [KYC_STATUS.PENDING_REVIEW]: { label: '审核中', tone: 'gold', target: '#kyc-submitted' },
    [KYC_STATUS.REQUIRES_ACTION]: { label: '待补件', tone: 'warn', target: '#kyc-submitted' },
    [KYC_STATUS.REJECTED]: { label: '未通过', tone: 'warn', target: '#kyc-submitted' },
    [KYC_STATUS.EXPIRED]: { label: '已过期', tone: 'warn', target: '#support' },
    [KYC_STATUS.NOT_STARTED]: { label: '未认证', tone: 'muted', target: '#kyc-start' },
    [KYC_STATUS.IN_PROGRESS]: { label: '未认证', tone: 'muted', target: '#kyc-start' },
  };
  const kyc = kycMeta[currentUser.kyc_status] || kycMeta[KYC_STATUS.NOT_STARTED];

  // 2026-09-20：PI 全状态映射；2026-10-16 与门控同源
  const piStateMap = {
    [PI_STATUS.APPROVED]: 'verified',
    [PI_STATUS.EXPIRED]: 'expired',
    [PI_STATUS.PENDING_REVIEW]: 'pending',
    [PI_STATUS.REJECTED]: 'rejected',
  };
  const piState = piStateMap[getPiStatusForUser(currentUser.id)] || 'none';
  const piMeta = {
    verified: { label: '已认证', tone: 'ok', target: null },
    pending: { label: '审核中', tone: 'gold', target: '#pi-submitted' },
    rejected: { label: '未通过', tone: 'warn', target: '#kyc-pi' },
    expired: { label: '已过期', tone: 'warn', target: '#kyc-pi' },
    none: { label: '未认证', tone: 'muted', target: '#kyc-pi' },
  };
  const pi = piMeta[piState] || piMeta.none;
  // 有效期（2026-12-04 晚）：原在设定页单列一行，设定只留可改项后归到认证行副行。
  // 只有 verified 才展示——过期 / 审核中时这行数字会与状态行矛盾。
  const piExpiry = currentUser.pi?.expiresAt;

  // 风险测评（2026-12-03）：行尾只写等级，未测评即入口提示
  const risk = getRiskAssessment(currentUser.id);
  const riskItem = risk
    ? { label: risk.label, tone: 'gold' }
    : { label: '未测评', tone: 'muted' };

  const handleLogout = () => {
    // 2026-12-02 标注：退出 = 回到游客态，落项目列表并保留底栏；
    // 不跳登录页——用户只是离开账户，不是要立刻重新登录。
    setIsLoggedIn(false);
    navigate('#projects');
  };

  // 账户菜单：两行认证状态居中（缺什么一眼看见），设定 / 关于收尾（账号与可信）。
  // 2026-12-02 标注：菜单行只留标签，不留解释性副行。
  // 2026-12-04 晚：消息通知那行早前已删（入口在探索页头铃铛）；资产账户 / 基金两行随四格底栏删除；
  // 「我的」本身也从底栏格降为探索页头像的二级页，定义 / 有效期这类事实收在这里。
  const menuItems = [
    { icon: Shield, label: '身份认证', state: kyc, hash: kyc.target },
    {
      icon: BadgeCheck,
      label: '专业投资者认证',
      state: pi,
      hash: pi.target,
      sub: piState === 'verified' && piExpiry ? `${t('有效期至')} ${piExpiry}` : undefined,
    },
    { icon: Gauge, label: '风险测评', state: riskItem, hash: '#risk-assessment' },
    { icon: HelpCircle, label: '帮助中心', hash: '#help' },
    { icon: UserPlus, label: '邀请好友', state: { label: '即将上线', tone: 'muted' }, hash: '#coming-soon/invite' },
    { icon: Settings, label: '设定', hash: '#settings' },
    { icon: Info, label: '关于', hash: '#about' },
  ];

  return (
    <div className="hb-app">
      <div className="hb-page">
        {backBar}
        <header className="hb-profile">
          {/* 默认头像对所有用户一致（2026-12-02 标注）：不带姓名首字，截图里不出现身份线索 */}
          <div className="hb-avatar" aria-hidden="true">
            <User size={26} strokeWidth={1.6} />
          </div>
          <div className="hb-profile-id">
            {/* 邮箱升为主字段（12px → 17px）：仍是打码值，完整地址在「个人信息」弹层核对 */}
            <h1 className="hb-profile-email">{maskEmail(currentUser.email)}</h1>
            <div className="hb-investorno">
              <span className="hb-investorno-key">UID：</span>
              <span className="hb-investorno-num">{investorNo}</span>
              <button
                type="button"
                className="hb-copyicon"
                aria-label={t('复制投资者编号')}
                onClick={handleCopyInvestorNo}
              >
                <Copy size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
          {/* 消息铃铛已于 2026-12-04 挪回探索页头（与「我的」头像同一行两端）：
              同一目的地只留一处入口，这里不再放第二枚。 */}
        </header>

        {/* 金刚区（2026-12-02）：四格 = 有多少 + 去哪里看。
            每格都必须有落点——点进去看不到明细的数字，比不放更糟。 */}
        <div className="hb-stats">
          {statCounts.map((s) => (
            <button
              key={s.key}
              type="button"
              className="hb-stat"
              onClick={() => navigate(s.hash)}
              aria-label={s.label}
            >
              <strong>{s.count}</strong>
              <span>{lang === 'en' ? s.short : s.label}</span>
            </button>
          ))}
        </div>

        <HbList plain>
          {/* 个人信息（2026-12-04 晚）：姓名 / 完整电邮从设定页归到这里，点开只读弹层。
              页面上仍是打码邮箱——完整值只在用户主动查看时出现，截图不外泄。 */}
          <HbRow
            icon={<User size={16} aria-hidden="true" />}
            label={t('个人信息')}
            chevron
            onClick={() => setInfoOpen(true)}
            ariaLabel={t('个人信息')}
          />
          {/* 客户经理（2026-12-02 二次反馈）：从独立区块降为普通一行——
              它是「找人」不是第二主功能；位置与文字保留，重量交给同构行式 */}
          <AccountManager onEscalate={() => navigate('#support')} compact />
          {menuItems.map(({ icon: Icon, ...item }) => {
            const clickable = Boolean(item.hash);
            return (
              <HbRow
                key={item.label}
                icon={<Icon size={16} aria-hidden="true" />}
                label={t(item.label)}
                sub={item.sub}
                value={
                  item.badge > 0 ? (
                    <span className="hb-count">{item.badge}</span>
                  ) : item.state ? (
                    <span className="hb-listrow-state" data-tone={item.state.tone !== 'muted' ? item.state.tone : undefined}>
                      {t(item.state.label)}
                    </span>
                  ) : null
                }
                chevron={clickable}
                onClick={clickable ? () => navigate(item.hash) : undefined}
                ariaLabel={t(item.label)}
              />
            );
          })}
        </HbList>

        <div style={{ marginTop: 'var(--hb-s5)' }}>
          {/* 高危动作：整组独立、离账户菜单一段，标红，避免误触相邻行 */}
          <HbList bare plain>
            <HbRow
              className="hb-listrow--danger"
              icon={<LogOut size={16} aria-hidden="true" />}
              label={t('退出登录')}
              onClick={() => setConfirmLogout(true)}
              ariaLabel={t('退出登录')}
            />
          </HbList>
        </div>
      </div>

      <HbSheet open={infoOpen} title={t('个人信息')} onClose={() => setInfoOpen(false)}>
        <HbList plain>
          <HbRow icon={<User size={16} aria-hidden="true" />} label={t('姓名')} value={t(currentUser.name)} />
          <HbRow icon={<Mail size={16} aria-hidden="true" />} label={t('邮箱')} value={currentUser.email} />
        </HbList>
      </HbSheet>

      <HbSheet open={confirmLogout} title={t('确定退出登录？')} onClose={() => setConfirmLogout(false)}>
        <p className="hb-sheet-note">{t('退出后需重新登录，才能继续查看项目与消息。')}</p>
        <div className="hb-btnrow">
          <HbButton variant="outline" block onClick={() => setConfirmLogout(false)}>{t('取消')}</HbButton>
          <HbButton variant="danger" block onClick={handleLogout}>{t('退出登录')}</HbButton>
        </div>
      </HbSheet>
    </div>
  );
}
