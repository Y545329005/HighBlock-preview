import { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Send, Headphones, UserRound, UserCog } from 'lucide-react';
import { currentUser, getLatestUserTicket, sendUserMessage, closeSupportTicket } from '../mock/data';
import { useLang } from '../i18n';
import { HbButton } from '../ui/components';
import '../ui/tokens.css';
import '../ui/kit.css';

// 在线客服（2026-11-30 去 bot 层 · 测试裁决「去掉机器人自动回复」）：
// 用户进入直接留言，消息直达人工队列（status: open），后台「客户消息」可见；无 bot 自助层与「转人工」动作。
// 会话持久化于 data.js supportTickets（按 currentUser 归属，刷新不失）；open 态 2.5s 轮询拉取客服回复
// （mock 无推送通道，对齐后台广播调度器先例；接后端由 WebSocket 替换）。
// 2026-12-01：换新基座——会话区铺满、输入条吸底，气泡按发送方分色。

const nowTime = () => new Date().toTimeString().slice(0, 5);

export default function Support({ navigate, goBack }) {
  const { t } = useLang();

  // 本地欢迎（仅 new 态首帧展示，不落库；落库欢迎语由 sendUserMessage 建单时写入）
  const WELCOME = {
    from: 'staff',
    text: t('您好，请描述您的问题，客服将尽快回复。'),
    time: nowTime(),
  };

  // 会话状态统一从数据层同步（单机 state 只做展示镜像）
  const [ticket, setTicket] = useState(() => getLatestUserTicket(currentUser.id));
  const [messages, setMessages] = useState(() => {
    const t0 = getLatestUserTicket(currentUser.id);
    return t0 ? [...t0.messages] : [WELCOME];
  });
  const [input, setInput] = useState('');
  const bottomRef = useRef(null);

  const status = ticket?.status || 'new'; // new=无会话(本地欢迎) / open / closed（bot 态仅旧快照历史数据）

  const syncTicket = (t0) => {
    setTicket(t0 ? { ...t0, messages: [...t0.messages] } : null);
    setMessages(t0 ? [...t0.messages] : [{ ...WELCOME, time: nowTime() }]);
  };
  const reload = () => syncTicket(getLatestUserTicket(currentUser.id));

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // open 态轮询客服回复（closed/bot/new 不轮询）
  useEffect(() => {
    if (status !== 'open') return undefined;
    const timer = setInterval(reload, 2500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, ticket?.id]);

  const send = () => {
    const text = input.trim();
    if (!text) return;
    sendUserMessage(currentUser.id, currentUser.name, text);
    setInput('');
    reload();
  };

  // 结束会话（2026-11-30 裁决：用户侧主动关闭入口；closed 后会话只读，再咨询开新会话）
  const handleCloseSession = () => {
    if (!ticket || ticket.status !== 'open') return;
    if (!window.confirm(t('确定结束本次会话？结束后如需再次咨询将开启新会话。'))) return;
    const res = closeSupportTicket(ticket.id, currentUser.name);
    if (!res.ok) return;
    reload();
  };

  const isHuman = status === 'open';
  const isClosed = status === 'closed';

  return (
    <div className="hb-app hb-app--chat">
      <div className="hb-chatbar">
        <button className="hb-back" aria-label={t('返回')} onClick={() => goBack('#profile')}>
          <ArrowLeft size={20} />
        </button>
        <h1 className="hb-chatbar-title">{t('在线客服')}</h1>
      </div>

      <div className={`hb-chatnote${isHuman ? ' is-live' : ''}`}>
        <Headphones size={14} aria-hidden="true" />
        <span>
          {isClosed
            ? t('上一场会话已结束，重新发送消息即可开启新咨询')
            : t('人工客服为您在线服务，请描述您的问题，客服将尽快回复')}
        </span>
      </div>

      <div className="hb-chat">
        {messages.map((m, i) => (
          <div key={i} className={`hb-msg hb-msg--${m.from === 'staff' ? 'staff' : m.from === 'user' ? 'user' : 'bot'}`}>
            {(m.from === 'bot' || m.from === 'staff') && (
              <span className="hb-msg-avatar">
                {m.from === 'staff' ? <UserCog size={14} /> : <Headphones size={14} />}
              </span>
            )}
            <div className="hb-msg-bubble">
              {m.from === 'staff' && (
                <span className="hb-msg-sender">
                  {t('人工客服')}
                  {ticket?.staffName ? ` · ${ticket.staffName}` : ''}
                </span>
              )}
              <span>{m.text}</span>
              <span className="hb-msg-time">{m.time}</span>
            </div>
            {m.from === 'user' && (
              <span className="hb-msg-avatar hb-msg-avatar--user">
                <UserRound size={14} />
              </span>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {isHuman && (
        <div className="hb-chat-close">
          <HbButton variant="text" onClick={handleCloseSession}>
            {t('结束会话')}
          </HbButton>
        </div>
      )}

      <div className="hb-chatinput">
        <input
          value={input}
          placeholder={isClosed ? t('会话已结束，输入新问题开启新咨询…') : isHuman ? t('请描述您的问题…') : t('请输入您的问题…')}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
        />
        <button className="hb-chatsend" aria-label={t('发送')} onClick={send} disabled={!input.trim()}>
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
