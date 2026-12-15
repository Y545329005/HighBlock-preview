import { Settings, Info, Copy, User, HelpCircle, ArrowLeft, Star, CalendarDays, ArrowLeftRight, FolderOpen, Footprints, MessageCircle, Landmark, Bell } from 'lucide-react';
import { currentUser, getInvestorNo, getRiskAssessment, notifications } from '../mock/data';
import { kycMetaOf, piMetaOf, piStateOf } from '../lib/accountStatus';
import AccountManager from '../components/AccountManager';
import { maskEmail, copyText } from '../lib';
import { useLang } from '../i18n';
import { featureEntry } from '../mock/features';
import { HbList, HbPill, HbRow } from '../ui/components';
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
// 版式：身份区（默认头像 + 打码邮箱 + UID）→ 专属客户经理 → 服务与记录 → 帮助 / 设定 / 关于。
//
// 2026-12-05 收口（16 行 → 7 行）：
// ① 投资计算器回基金详情、日历回资产页——两处都已有正向入口，这里不再留第二入口；
// ② 「专属服务」与「待办」两页先后下线：动作类提示留在拦截点，等待类留在业务页
//    （规划 / 缴款 / 简报在财富页，咨询记录在本页服务与记录，客户经理本页已有）；
// ③ 帮助 / 设定 / 关于回顶层；税务并入个人信息；多主体下线（entities: hidden），
//    「账户与设置」二级页取消——它只剩两项，为一个二级页付一层导航不值；
// ④ 邀请好友未开闸，入口下线（features.invite = hidden）；
// ⑤ 登出移入设定（2026-12-05 标注）：登出是动作，不是目的地；和改密 / 删号同域。
//    本页从此没有危险行，也不再需要退出确认弹层。
//
// 未迁移的部分：AccountManager 是共用组件（项目详情也在用），本轮只在其外层补
// .hb-app 作用域下的样式覆盖，不动组件本身——项目详情迁完再统一收口。

export default function Profile({ navigate, goBack, setToast, isLoggedIn = true }) {
  const { t, lang } = useLang();
  // 游客版「我的」（2026-12-02 拍板：未登录也能看到入口页，动作层再拦）。
  // currentUser 是模块级单例（默认 u1），任何局部条件渲染都会漏出别人的邮箱与认证状态，
  // 因此整页 early return，游客分支不读 currentUser 的任何字段。

  // 顶栏不单开一行（2026-12-04 晚）：返回键直接坐在身份区左侧，页面从身份开始。
  // 73px 的顶栏本来是 44px 返回键 + 留白撑起来的，删标题省不了它；并进来才是真省。
  // 320 下邮箱会省略号收尾（.hb-profile-email 已是 nowrap + ellipsis），不折行。
  const backButton = (
    <button className="hb-back hb-profile-back" aria-label={t('返回')} onClick={() => goBack('#home')}>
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
              <User size={20} strokeWidth={1.7} />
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
  // 四格入口（2026-12-05 标注）：不再报数字——数字要靠解释才知道是什么，图标一眼就懂。
  // 四格仍各有列表落点；英文用短词，避免 1/4 格里折行。
  const statItems = [
    { key: 'favorites', label: t('关注'), short: t('已关注'), hash: '#favorites', icon: Star },
    { key: 'history', label: t('足迹'), short: t('足迹'), hash: '#history', icon: Footprints },
    { key: 'my-events', label: t('路演'), short: t('路演'), hash: '#my-events', icon: CalendarDays },
    { key: 'compare', label: t('对比'), short: t('对比'), hash: '#compare', icon: ArrowLeftRight },
  ];

  const investorNo = getInvestorNo(currentUser.id);
  // 站内信（2026-12-10）：入口从探索页头搬到这里，未读口径沿用原实现——
  // 全员通知 + 发给当前用户、且未读。这条口径只有一处，改的时候不要各算一遍。
  const unread = notifications
    .filter((n) => (!n.toUserId || n.toUserId === currentUser.id) && !n.read).length;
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

  // 账户菜单（2026-12-04 晚）：身份事实与三道资格闸门收进「个人资料」页，
  // 这里只留一行入口 + 状态摘要；异常状态（PI 未认证 / 未测评）才写副行，
  // 全部正常时不重复「已认证」这类无信息量的词。
  const credentialsSub = piState !== 'verified' || !risk
    ? `${t('专业投资者')} ${t(pi.label)} · ${t(riskItem.label)}`
    : undefined;
  // 投资移民配套（2026-12-15 标注）：紧跟「个人信息」下方——CIES 客群与 PI 客群重合，
  // 入口贴着含 PI 状态摘要的身份行；同时保留 featureEntry 三态开关，不另做门控。
  const ciesEntry = featureEntry('cies', '#cies');
  // 服务与记录（2026-12-05）：只留「我手里有什么」。
  // 待办页已下线：动作类提示留在拦截点（申购 / 认购 / 认证），等待类留在业务页；
  // 角标不再有承载——一个数着「等平台」的角标永远清不掉，只是噪音。
  // 2026-12-06：咨询记录从财富页移到这里——它是服务过程，不是资产。
  const primaryItems = [
    { icon: FolderOpen, label: '文件中心', hash: '#documents' },
    { icon: MessageCircle, label: '咨询记录', hash: '#inquiries' },
    { icon: Footprints, label: '年度投资足迹', hash: '#annual-review' },
  ];

  // 支持与设置（2026-12-05 标注）：帮助 / 设定 / 关于回顶层。它们是平台级入口，
  // 不是账户事实，不再和多主体、税务挤在一个二级页里。
  const supportItems = [
    { icon: HelpCircle, label: '帮助中心', hash: '#help' },
    { icon: Settings, label: '设定', hash: '#settings' },
    { icon: Info, label: '关于', hash: '#about' },
  ];

  return (
    <div className="hb-app">
      <div className="hb-page">
        <header className="hb-profile">
          {backButton}
          {/* 默认头像对所有用户一致（2026-12-02 标注）：不带姓名首字，截图里不出现身份线索。
              2026-12-05 标注：56 → 44，头像不再压过邮箱；图标同步 26 → 20。 */}
          <div className="hb-avatar" aria-hidden="true">
            <User size={20} strokeWidth={1.7} />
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

        {/* 四格入口（2026-12-05）：图标 + 标签，不报数字；每格仍各有列表落点。 */}
        <div className="hb-stats">
          {statItems.map(({ key, label, short, hash, icon: Icon }) => {
            const text = lang === 'en' ? short : label;
            return (
              <button
                key={key}
                type="button"
                className="hb-stat"
                onClick={() => navigate(hash)}
                aria-label={text}
              >
                <Icon size={20} strokeWidth={1.7} aria-hidden="true" />
                <span>{text}</span>
              </button>
            );
          })}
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
          {/* 投资移民配套（2026-12-15 标注）：放在个人信息正下方，与 PI 认证关系相邻 */}
          {ciesEntry ? (
            <HbRow
              icon={<Landmark size={16} aria-hidden="true" />}
              label={t('投资移民配套')}
              sub={t('平台资产与交易证明')}
              chevron
              onClick={() => navigate(ciesEntry.hash)}
              ariaLabel={t('投资移民配套')}
            />
          ) : null}
          {/* 站内信（2026-12-10 标注）：消息属于账户域，不是每次打开都要看的东西。
              从探索页头右端降到「我的」列表一行，行尾只挂未读数，不再占工具位。 */}
          <HbRow
            icon={<Bell size={16} aria-hidden="true" />}
            label={t('消息通知')}
            value={unread > 0 ? <HbPill tone="gold">{unread}</HbPill> : null}
            chevron
            onClick={() => navigate('#notifications')}
            ariaLabel={t('消息通知')}
          />
          {/* 客户经理（2026-12-02 二次反馈）：从独立区块降为普通一行——
              它是「找人」不是第二主功能；位置与文字保留，重量交给同构行式 */}
          <AccountManager onEscalate={() => navigate('#support')} onOpen={() => navigate('#advisor')} compact />
          {primaryItems.map(({ icon: Icon, ...item }) => (
            <HbRow
              key={item.label}
              icon={<Icon size={16} aria-hidden="true" />}
              label={t(item.label)}
              chevron
              onClick={() => navigate(item.hash)}
              ariaLabel={t(item.label)}
            />
          ))}
          {supportItems.map(({ icon: Icon, label, hash }) => (
            <HbRow
              key={label}
              icon={<Icon size={16} aria-hidden="true" />}
              label={t(label)}
              chevron
              onClick={() => navigate(hash)}
              ariaLabel={t(label)}
            />
          ))}
        </HbList>
      </div>
    </div>
  );
}
