import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage, Side } from '../types/chess';
import { formatClockTime } from '../utils/format';

interface ChatPanelProps {
  messages: ChatMessage[];
  localSide?: Side;
  disabled?: boolean;
  onSendMessage: (text: string) => void;
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  localSide,
  disabled = false,
  onSendMessage,
}) => {
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || disabled) return;
    onSendMessage(trimmed.slice(0, 500));
    setDraft('');
  };

  return (
    <div className="flex flex-col h-full min-h-[260px]">
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2">
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-center text-xs text-stone-500 py-8">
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
                        ? 'bg-white border-stone-400'
                        : 'bg-stone-800 border-stone-500'
                    }`}
                  />
                  <span className="text-[11px] font-medium text-stone-400">
                    {msg.senderName}
                  </span>
                  <span className="text-[10px] text-stone-500">
                    {formatClockTime(msg.timestampMs)}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm break-words ${
                    isMine
                      ? 'bg-emerald-600 text-white rounded-tr-xs'
                      : 'bg-stone-800 text-stone-100 rounded-tl-xs border border-stone-700/70'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      <form
        onSubmit={handleSubmit}
        className="border-t border-stone-800 p-2.5 flex items-center gap-2 bg-stone-900/60"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          disabled={disabled}
          placeholder={disabled ? 'Đang chờ kết nối...' : 'Nhắn tin cho đối thủ...'}
          className="flex-1 bg-stone-950 border border-stone-700/80 rounded-xl px-3 py-2.5 text-base sm:text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-emerald-500 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim()}
          aria-label="Gửi tin nhắn"
          className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-stone-800 disabled:text-stone-500 text-white transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
