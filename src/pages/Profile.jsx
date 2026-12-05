import { useState } from 'react';
import { Settings, Info, Copy, User, LogOut, HelpCircle, UserPlus, ArrowLeft, CalendarDays, FolderOpen, Footprints, Calculator, ListTodo, Sparkles, Landmark, FileCheck } from 'lucide-react';
import {
  currentUser,
  getFavoriteProjects, getViewedProjects, getMyRegistrations, getCompareProjects, getInvestorNo,
  getRiskAssessment,
} from '../mock/data';
import { kycMetaOf, piMetaOf, piStateOf } from '../lib/accountStatus';
import { buildTasks } from '../lib/tasks';
import AccountManager from '../components/AccountManager';
import { maskEmail, copyText } from '../lib';
import { useLang } from '../i18n';
import { HbList, HbRow, HbSheet, HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
import '../ui/modules.css';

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
  // 退出登录二次确认（2026-12-02）：这一行紧挨着页面底边，误触的代价是整段未读/未读状态
  // 与浏览位置都要重来。确认只回答「确定离开吗」，不做红色警告页——退出本身可逆。
  const [confirmLogout, setConfirmLogout] = useState(false);
  // 游客版「我的」（2026-12-02 拍板：未登录也能看到入口页，动作层再拦）。
  // currentUser 是模块级单例（默认 u1），任何局部条件渲染都会漏出别人的邮箱与认证状态，
  // 因此整页 early return，游客分支不读 currentUser 的任何字段。

  // 顶栏不单开一行（2026-12-04 晚）：返回键直接坐在身份区左侧，页面从身份开始。
  // 73px 的顶栏本来是 44px 返回键 + 留白撑起来的，删标题省不了它；并进来才是真省。
  // 320 下邮箱会省略号收尾（.hb-profile-email 已是 nowrap + ellipsis），不折行。
  const backButton = (
    <button className="hb-back hb-profile-back" aria-label={t('返回')} onClick={() => goBack('#projects')}>
      <ArrowLeft size={20} />
    </button>
  );

  if (!isLoggedIn) {
    return (
      <div className="hb-app">
        <div className="hb-page">
          <header className="hb-profile">
            {backButton}
            <div className="hb-avatar" aria-hidden="true">
              <User size={26} strokeWidth={1.6} />
            </div>
            <div className="hb-profile-id">
              <h1 className="hb-profile-email">{t('欢迎使用 HighBlock')}</h1>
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
              label={t('关于 HighBlock')}
              chevron
              onClick={() => navigate('#about')}
              ariaLabel={t('关于 HighBlock')}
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

  // KYC / PI 状态映射与门控同源：映射收在 lib/accountStatus，与「个人资料」页共用一份，
  // 两边各写一份迟早会出现「我的说已认证、明细页说审核中」。
  const kyc = kycMetaOf(currentUser);
  const piState = piStateOf(currentUser);
  const pi = piMetaOf(currentUser);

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

  // 账户菜单（2026-12-04 晚）：身份事实与三道资格闸门收进「个人资料」页，
  // 这里只留一行入口 + 状态摘要；异常状态（PI 未认证 / 未测评）才写副行，
  // 全部正常时不重复「已认证」这类无信息量的词。
  const credentialsSub = piState !== 'verified' || !risk
    ? `${t('专业投资者')} ${t(pi.label)} · ${t(riskItem.label)}`
    : undefined;
  const menuItems = [
    // 多主体与税务（2026-12-05）：都是「账户事实」，与设定/关于同组；
    // 机构主体只读合并，税务只读状态，更新都走客户经理。
    { icon: Landmark, label: '多主体账户', hash: '#entities' },
    { icon: FileCheck, label: '税务状态', hash: '#tax' },
    { icon: HelpCircle, label: '帮助中心', hash: '#help' },
    { icon: UserPlus, label: '邀请好友', state: { label: '即将上线', tone: 'muted' }, hash: '#coming-soon/invite' },
    { icon: Settings, label: '设定', hash: '#settings' },
    { icon: Info, label: '关于', hash: '#about' },
  ];
  // 工具（2026-12-05）：四个新模块都不是「账户事实」，与上面的菜单分一组，
  // 避免把日历/文件混进认证与设置里。入口只此一处，底栏不改。
  // 待办放第一行并带角标：它是这一组里唯一「每次打开都可能用」的页面。
  const taskCount = buildTasks(t, lang).length;
  const toolItems = [
    // 专属服务（2026-12-05）：服务动态流，聚合「待办 + 已完成」——放第一位，
    // 是这一组里唯一回答「平台为我做了什么」的入口；待办中心仍是它的高频直达。
    { icon: Sparkles, label: '专属服务', hash: '#services' },
    { icon: ListTodo, label: '待办中心', hash: '#tasks', badge: taskCount },
    { icon: CalendarDays, label: '日历', hash: '#calendar' },
    { icon: FolderOpen, label: '文件中心', hash: '#documents' },
    { icon: Footprints, label: '年度投资足迹', hash: '#annual-review' },
    { icon: Calculator, label: '投资计算器', hash: '#fee-calculator' },
  ];

  return (
    <div className="hb-app">
      <div className="hb-page">
        <header className="hb-profile">
          {backButton}
          {/* 默认头像对所有用户一致（2026-12-02 标注）：不带姓名首字，截图里不出现身份线索 */}
          <div className="hb-avatar" aria-hidden="true">
            <User size={26} strokeWidth={1.6} />
          </div>
          <div className="hb-profile-id">
            {/* 邮箱升为主字段（12px → 17px）：仍是打码值，完整地址在「个人资料」页核对 */}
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
          {/* 个人资料（2026-12-04 晚）：姓名 / 电邮与三道资格闸门（KYC / PI / 风险测评）
              收进独立页；这里一行入口，行尾是 KYC 状态（最硬的那道闸门），
              异常时副行点出 PI 与风险测评，全部正常则不写副行。 */}
          <HbRow
            icon={<User size={16} aria-hidden="true" />}
            label={t('个人信息')}
            sub={credentialsSub}
            value={
              <span className="hb-listrow-state" data-tone={kyc.tone !== 'muted' ? kyc.tone : undefined}>
                {t(kyc.label)}
              </span>
            }
            chevron
            onClick={() => navigate('#personal-info')}
            ariaLabel={t('个人信息')}
          />
          {/* 客户经理（2026-12-02 二次反馈）：从独立区块降为普通一行——
              它是「找人」不是第二主功能；位置与文字保留，重量交给同构行式 */}
          <AccountManager onEscalate={() => navigate('#support')} onOpen={() => navigate('#advisor')} compact />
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

        {/* 工具（2026-12-05）：年度足迹 / 文件中心 / 日历 / 计算器 */}
        <div style={{ marginTop: 'var(--hb-s5)' }}>
          <HbList plain>
            {toolItems.map(({ icon: Icon, ...item }) => (
              <HbRow
                key={item.label}
                icon={<Icon size={16} aria-hidden="true" />}
                label={t(item.label)}
                value={item.badge > 0 ? <span className="hb-count">{item.badge}</span> : null}
                chevron
                onClick={() => navigate(item.hash)}
                ariaLabel={t(item.label)}
              />
            ))}
          </HbList>
        </div>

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
