import { useState } from 'react';
import { ArrowLeft, ClipboardList, Calendar, Headphones, CheckCheck, Coins, Landmark } from 'lucide-react';
import { notifications, currentUser, markNotificationRead } from '../mock/data';
import { useLang } from '../i18n';
import { HbEmpty, HbTabs } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';
// 2026-11-30 测试裁决「不允许用户删除」：单条删除（叉号）与清空按钮已摘除，
// removeNotification/clearNotifications 数据层函数一并移除；页内仅保留「全部已读」（阅读状态，非删除）

// 2026-10-16 口径修订：资金与 SPV 签署全线下——wallet（资金）分类随钱包账本摘除，
// 通知只保留 申购/活动/服务 三类
const typeMeta = {
  subscription: { labelKey: '咨询', icon: ClipboardList, cls: 'sub' },
  event: { labelKey: '活动', icon: Calendar, cls: 'event' },
  service: { labelKey: '服务', icon: Headphones, cls: 'service' },
  // 2026-10-28：资金与基金通知随 P1/P2 恢复。此前缺失会让它们落到 service 兜底（耳机图标 + 无处可筛）
  fund: { labelKey: '基金', icon: Coins, cls: 'fund' },
  wallet: { labelKey: '资金', icon: Landmark, cls: 'wallet' },
};

// 分类页签的顺序（2026-12-02）：只定顺序，不决定显隐——见组件内的 TYPE_TABS 过滤。
const TYPE_TABS = [
  { key: 'fund', labelKey: '基金' },
  { key: 'wallet', labelKey: '资金' },
  { key: 'subscription', labelKey: '咨询' },
  { key: 'event', labelKey: '活动' },
  { key: 'service', labelKey: '服务' },
];

export default function Notifications({ navigate, goBack }) {
  const { t } = useLang();
  const [tab, setTab] = useState('all');
  // refresh hack：依赖 mock 数据修改后强制组件重渲染（unread 状态变化、markNotificationRead 后 UI 同步）
  const [, setRefresh] = useState(0);

  // 2026-09-11 定向通知后：收件箱 = 全员通知（无 toUserId）+ 发给当前用户的通知
  const myNotifications = notifications.filter(n => !n.toUserId || n.toUserId === currentUser.id);

  const list = myNotifications
    .filter(n => tab === 'all' || n.type === tab)
    .map(n => ({ ...n }));

  const handleRead = (n) => {
    if (!n.read) {
      markNotificationRead(n.id);
      setRefresh(r => r + 1);
    }
  };

  const markAllRead = () => {
    myNotifications.forEach(n => markNotificationRead(n.id));
    setRefresh(r => r + 1);
  };

  const unreadCount = myNotifications.filter(n => !n.read).length;
  // 页签只列当前真有通知的分类（2026-12-02）：空分类点进去只有空态，等于给用户一条死路。
  // 数据多了分类自动出现——基金 / 资金现在没有通知，所以不出现；来了就自己出来。
  const tabs = [
    { key: 'all', labelKey: '全部' },
    ...TYPE_TABS.filter(tb => myNotifications.some(n => n.type === tb.key)),
  ];
  // 各分类未读数（#25 收口）：tabs 徽章，全部 = 总未读，分类 = 该分类未读
  const unreadByType = (key) =>
    key === 'all'
      ? myNotifications.filter(n => !n.read).length
      : myNotifications.filter(n => n.type === key && !n.read).length;

  return (
    <div className="hb-app">
      <div className="hb-page">
        <div className="hb-sticky">
          <div className="hb-detailbar" style={{ padding: '0 0 8px' }}>
            <div className="hb-titlegroup">
              <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#profile')}><ArrowLeft size={20} /></button>
              <h1 className="hb-display" style={{ fontSize: 'var(--hb-display-sm)', margin: 0 }}>{t('消息通知')}</h1>
            </div>
            {unreadCount > 0 ? (
              <button className="hb-btn hb-btn--text hb-detailbar-end" onClick={markAllRead} style={{ fontSize: 'var(--hb-text-base)' }}>
                <CheckCheck size={14} /> {t('全部已读')}
              </button>
            ) : <span />}
          </div>
          <HbTabs
            compact={tabs.length > 5}
            ariaLabel={t('消息通知')}
            value={tab}
            onChange={setTab}
            items={tabs.map(tb => ({
              key: tb.key,
              label: unreadByType(tb.key) > 0
                ? `${t(tb.labelKey)} (${unreadByType(tb.key) > 99 ? '99+' : unreadByType(tb.key)})`
                : t(tb.labelKey),
            }))}
          />
        </div>

        <div className="hb-body">
          {list.length === 0 ? (
            <HbEmpty title={t('暂无相关通知')} />
          ) : (
            <div className="hb-list" style={{ borderTop: 0 }}>
              {list.map(n => {
                const meta = typeMeta[n.type] || typeMeta.service;
                const Icon = meta.icon;
                return (
                  <button
                    key={n.id}
                    type="button"
                    className={`hb-noteitem${n.read ? '' : ' is-unread'}`}
                    onClick={() => { handleRead(n); if (n.link) navigate(n.link); }}
                  >
                    <span className="hb-noteitem-icon"><Icon size={16} /></span>
                    <span className="hb-noteitem-body">
                      <span className="hb-noteitem-title">
                        {(() => { let s = t(n.title); Object.entries(n.args || {}).forEach(([k, v]) => { s = s.split(`{${k}}`).join(String(t(v))); }); return s; })()}
                        {!n.read ? <span className="hb-unread" aria-hidden="true" /> : null}
                      </span>
                      <span className="hb-noteitem-text">{(() => { let s = t(n.body); Object.entries(n.args || {}).forEach(([k, v]) => { s = s.split(`{${k}}`).join(String(t(v))); }); return s; })()}</span>
                      <span className="hb-noteitem-time">{n.createdAt}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
