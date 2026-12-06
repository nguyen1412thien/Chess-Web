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
          <div className="h-full flex items-center justify-center text-center text-xs text-[#7E766C] py-8">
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
                        ? 'bg-[#F5F1EA] border-[#B6AEA3]'
                        : 'bg-[#191715] border-[#7E766C]'
                    }`}
                  />
                  <span className="text-[11px] font-medium text-[#B6AEA3]">
                    {msg.senderName}
                  </span>
                  <span className="text-[10px] text-[#7E766C]">
                    {formatClockTime(msg.timestampMs)}
                  </span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm break-words ${
                    isMine
                      ? 'bg-[#D4A359] text-[#14110D] font-medium rounded-tr-xs'
                      : 'bg-[#24211E] text-[#F5F1EA] rounded-tl-xs border border-[#312D28]'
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
        className="border-t border-[#312D28] p-2.5 flex items-center gap-2 bg-[#141210]"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          disabled={disabled}
          placeholder={disabled ? 'Đang chờ kết nối...' : 'Nhắn tin cho đối thủ...'}
          className="flex-1 bg-[#0F0E0D] border border-[#312D28] rounded-xl px-3 py-2.5 text-base sm:text-sm text-[#F5F1EA] placeholder:text-[#7E766C] focus:outline-none focus:border-[#D4A359] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim()}
          aria-label="Gửi tin nhắn"
          className="p-2.5 rounded-xl bg-[#D4A359] hover:bg-[#E2B56E] disabled:bg-[#24211E] disabled:text-[#7E766C] text-[#14110D] transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
