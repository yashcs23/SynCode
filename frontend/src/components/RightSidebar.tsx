import React, { useState, useRef, useEffect } from 'react';
import {
  Users,
  MessageSquare,
  Send,
  ChevronRight,
  ChevronLeft,
  Circle,
} from 'lucide-react';
import { Button } from './ui/Button.js';
import type { Participant, ChatMessage } from '../types.js';

interface RightSidebarProps {
  participants: Participant[];
  currentUser: Participant | null;
  chatMessages: ChatMessage[];
  onSendMessage: (text: string) => void;
  isOpen: boolean;
  onToggle: () => void;
}

export const RightSidebar: React.FC<RightSidebarProps> = ({
  participants,
  currentUser,
  chatMessages,
  onSendMessage,
  isOpen,
  onToggle,
}) => {
  const [activeTab, setActiveTab] = useState<'chat' | 'participants'>('chat');
  const [inputText, setInputText] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevMessagesLength = useRef<number>(chatMessages.length);

  useEffect(() => {
    if (activeTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    } else if (chatMessages.length > prevMessagesLength.current) {
      const diff = chatMessages.length - prevMessagesLength.current;
      setUnreadChatCount((prev) => prev + diff);
    }
    prevMessagesLength.current = chatMessages.length;
  }, [chatMessages, activeTab]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    onSendMessage(inputText.trim());
    setInputText('');
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (!isOpen) {
    return (
      <div className="room-sidebar room-sidebar--collapsed select-none">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggle}
          title="Expand sidebar"
        >
          <ChevronLeft size={16} />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => {
            onToggle();
            setActiveTab('chat');
            setUnreadChatCount(0);
          }}
          title="Open room chat"
          style={{ position: 'relative' }}
        >
          <MessageSquare size={16} />
          {unreadChatCount > 0 ? (
            <span
              style={{
                position: 'absolute',
                top: -2,
                right: -2,
                width: 15,
                height: 15,
                borderRadius: '50%',
                background: 'var(--accent)',
                color: 'var(--accent-ink)',
                fontSize: 9,
                fontWeight: 700,
                display: 'grid',
                placeItems: 'center',
              }}
            >
              {unreadChatCount}
            </span>
          ) : null}
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => {
            onToggle();
            setActiveTab('participants');
          }}
          title="Open participants"
        >
          <Users size={16} />
        </Button>
      </div>
    );
  }

  return (
    <aside className="room-sidebar select-none">
      {/* Top Sidebar Header with Tabs & Collapse Button */}
      <div className="room-sidebar__header">
        <div className="room-panel-tabs">
          <button
            type="button"
            onClick={() => {
              setActiveTab('chat');
              setUnreadChatCount(0);
            }}
            className={`room-panel-tab${activeTab === 'chat' ? ' room-panel-tab--active' : ''}`}
          >
            <MessageSquare size={13} />
            <span>Chat</span>
            {unreadChatCount > 0 ? (
              <span
                style={{
                  minWidth: 16,
                  height: 16,
                  paddingInline: 4,
                  borderRadius: 999,
                  background: 'var(--accent)',
                  color: 'var(--accent-ink)',
                  fontSize: 10,
                  fontWeight: 700,
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {unreadChatCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('participants')}
            className={`room-panel-tab${
              activeTab === 'participants' ? ' room-panel-tab--active' : ''
            }`}
          >
            <Users size={13} />
            <span>People ({participants.length})</span>
          </button>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onToggle}
          title="Collapse sidebar"
          style={{ width: 28, height: 28 }}
        >
          <ChevronRight size={15} />
        </Button>
      </div>

      {/* Tab Content */}
      {activeTab === 'chat' ? (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="room-chat-messages">
            {chatMessages.length === 0 ? (
              <div
                className="h-full flex flex-col items-center justify-center text-center p-4"
                style={{ color: 'var(--muted)' }}
              >
                <MessageSquare
                  size={28}
                  style={{ color: 'var(--accent)', opacity: 0.5, marginBottom: 8 }}
                />
                <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
                  Room chat is ready
                </p>
                <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted)' }}>
                  Talk through edge cases right beside the code.
                </p>
              </div>
            ) : (
              chatMessages.map((msg) => {
                if (msg.isSystem) {
                  return (
                    <div key={msg.id} className="room-chat-system">
                      {msg.text}
                    </div>
                  );
                }

                const isMe = msg.senderId === currentUser?.id;

                return (
                  <div
                    key={msg.id}
                    className={`room-chat-msg${isMe ? ' room-chat-msg--me' : ''}`}
                  >
                    <div className="room-chat-msg__meta">
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          backgroundColor: msg.color,
                        }}
                      />
                      <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {msg.sender}
                        {isMe ? ' (You)' : ''}
                      </span>
                      <span style={{ fontFamily: 'var(--font-mono)' }}>
                        {formatTime(msg.timestamp)}
                      </span>
                    </div>

                    <div className="room-chat-msg__bubble">{msg.text}</div>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSend} className="room-chat-form">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Message collaborators..."
              maxLength={1000}
            />
            <Button
              type="submit"
              variant="primary"
              size="icon"
              disabled={!inputText.trim()}
              title="Send message"
              style={{ width: 34, height: 34 }}
            >
              <Send size={14} />
            </Button>
          </form>
        </div>
      ) : (
        <div
          className="flex-1 overflow-y-auto p-3"
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div
            style={{
              fontSize: 10,
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: 'var(--muted)',
              marginBottom: 4,
            }}
          >
            Online in room ({participants.length})
          </div>

          {participants.map((p) => {
            const isMe = p.id === currentUser?.id;
            return (
              <div key={p.id} className="room-participant-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 8,
                      backgroundColor: p.color,
                      color: '#10110f',
                      display: 'grid',
                      placeItems: 'center',
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    {p.username.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)' }}>
                        {p.username}
                      </span>
                      {isMe ? (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 600,
                            padding: '1px 6px',
                            borderRadius: 4,
                            background: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }}
                        >
                          You
                        </span>
                      ) : null}
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 10,
                        color: 'var(--muted)',
                      }}
                    >
                      <Circle size={7} fill="var(--success)" color="var(--success)" />
                      <span>Active</span>
                    </div>
                  </div>
                </div>

                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    backgroundColor: p.color,
                  }}
                  title="Cursor color"
                />
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
};
