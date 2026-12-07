import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage, Side } from '../types/chess';
import { formatClockTime } from '../utils/format';

interface ChatPanelProps {
  messages: ChatMessage[];
  localSide?: Side;
  disabled?: boolean;
  isVisible?: boolean;
  onSendMessage: (text: string) => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  localSide,
  disabled = false,
  isVisible = true,
  onSendMessage,
}) => {
  const [draft, setDraft] = useState('');
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isVisible) return;
    const el = listContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages.length, isVisible]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || disabled) return;
    onSendMessage(trimmed.slice(0, 500));
    setDraft('');
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div ref={listContainerRef} className="flex-1 overflow-y-auto px-3 py-2 space-y-2 bg-white">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-xs text-slate-400 py-8">
            Chưa có tin nhắn nào. Hãy gửi lời chào tới đối thủ!
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = localSide ? msg.senderSide === localSide : false;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-0.5 px-1">
                  <span
                    className={`w-2 h-2 rounded-full border ${
                      msg.senderSide === 'white'
                        ? 'bg-white border-slate-400'
                        : 'bg-slate-800 border-slate-800'
                    }`}
                  />
                  <span className="text-[11px] font-medium text-slate-500">
                    {msg.senderName}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {formatClockTime(msg.timestampMs)}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm break-words ${
                    isMine
                      ? 'bg-[#007AFF] text-white rounded-tr-xs'
                      : 'bg-slate-100 text-slate-800 rounded-tl-xs border border-slate-200'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-slate-200 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] lg:pb-2.5 flex items-center gap-2 bg-slate-50"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          disabled={disabled}
          placeholder={disabled ? 'Đang chờ kết nối...' : 'Nhắn tin cho đối thủ...'}
          className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#007AFF] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim()}
          aria-label="Gửi tin nhắn"
          className="p-2.5 rounded-xl bg-[#007AFF] hover:bg-[#0062CC] disabled:bg-slate-200 disabled:text-slate-400 text-white transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
