import React, { useEffect, useRef } from 'react';
import { MessageSquare, Loader2 } from 'lucide-react';
import { ChatMessage, MessageType, RemotePeerData } from '../../types';
import { MessageBubble } from './MessageBubble';

interface ChatAreaProps {
  messages: ChatMessage[];
  remotePeer: RemotePeerData | null;
  remoteStream: MediaStream | null;
  onDeleteMessage: (id: string) => void;
  onEditMessage?: (msg: ChatMessage) => void;
  onReply: (msg: ChatMessage) => void;
  fileTransferProgress: Record<string, { progress: number; fileName: string; direction: 'incoming' | 'outgoing' }>;
  uploadingFile: { fileName: string; fileSize: string; fileType: string } | null;
  uploadProgress: number;
  peerName?: string;
  selectedMessageId?: string | null;
  selectedMessageIds?: string[];
  onSelectRequest?: (msg: ChatMessage | null) => void;
  onToggleSelect?: (msg: ChatMessage) => void;
}

export const ChatArea = React.memo<ChatAreaProps>(({
  messages,
  remoteStream,
  onDeleteMessage,
  onEditMessage,
  onReply,
  fileTransferProgress,
  uploadingFile,
  uploadProgress,
  peerName,
  selectedMessageId,
  selectedMessageIds = [],
  onSelectRequest,
  onToggleSelect
}) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
      scrollToBottom();
  }, [messages, fileTransferProgress, uploadingFile, uploadProgress]);

  return (
    <div className="flex-1 overflow-y-auto px-4 space-y-3 no-scrollbar pb-2 pt-2">
        {messages.length === 0 && !remoteStream && (
            <div className="flex flex-col items-center justify-center h-full opacity-30 pointer-events-none">
                <MessageSquare size={48} className="mb-2" />
                <p className="text-sm font-bold">ابدأ المحادثة الآن</p>
            </div>
        )}
        
        {messages.map((msg) => {
            if (msg.type === MessageType.SYSTEM) {
                return (
                    <div key={msg.id} className="flex justify-center my-2 animate-fade-in">
                        <span className="text-[9px] font-bold text-brand-textDark/70 dark:text-white/50 bg-black/5 dark:bg-white/5 px-2 py-1 rounded-full border border-black/5 dark:border-white/5 uppercase">
                            {msg.content}
                        </span>
                    </div>
                );
            }

            return (
                <MessageBubble 
                    key={msg.id} 
                    msg={msg} 
                    onDeleteRequest={onDeleteMessage} 
                    onEditRequest={onEditMessage}
                    onReply={onReply}
                    onForward={onReply}
                    peerName={peerName}
                    selectedMessageId={selectedMessageId}
                    selectedMessageIds={selectedMessageIds}
                    onSelectRequest={onSelectRequest}
                    onToggleSelect={onToggleSelect}
                />
            );
        })}

        {Object.entries(fileTransferProgress).map(([id, data]) => {
            if (data.direction === 'outgoing') return null;
            return (
                <div key={id} className="flex justify-end animate-fade-in relative group my-2">
                    <div className="max-w-[85%] flex flex-col rounded-2xl shadow-lg border border-black/5 dark:border-white/5 bg-brand-lightSurface dark:bg-slate-800 text-brand-textDark dark:text-white rounded-tl-none">
                        <div className="px-3 py-2 pt-2">
                                <div className="min-w-[200px]">
                                    <div className="flex items-center gap-2 mb-2"><div className="w-8 h-8 bg-black/10 dark:bg-white/10 rounded-lg flex items-center justify-center shrink-0"><Loader2 size={16} className="text-brand-textDark dark:text-white animate-spin" /></div><div className="flex-1 min-w-0"><p className="font-bold truncate text-xs">{data.fileName}</p></div></div>
                                    <div className="w-full bg-black/20 rounded-full h-1 mb-1 overflow-hidden"><div className="h-full bg-emerald-500 rounded-full transition-all duration-200" style={{ width: `${Math.max(5, data.progress)}%` }}></div></div>
                                    <div className="flex justify-between items-center text-[9px] font-bold opacity-90"><span>جاري الاستلام...</span><span>{data.progress}%</span></div>
                                </div>
                        </div>
                    </div>
                </div>
            );
        })}

        {uploadingFile && (
            <div className="flex justify-start animate-fade-in relative group my-2">
                <div className="max-w-[85%] flex flex-col rounded-2xl shadow-lg border border-white/5 bg-emerald-600 text-white rounded-tr-none">
                    <div className="px-3 py-2 pt-2">
                            <div className="min-w-[200px]">
                                <div className="flex items-center gap-2 mb-2"><div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center shrink-0"><Loader2 size={16} className="text-white animate-spin" /></div><div className="flex-1 min-w-0"><p className="font-bold truncate text-xs">{uploadingFile.fileName}</p></div></div>
                                <div className="w-full bg-black/20 rounded-full h-1 mb-1 overflow-hidden"><div className="h-full bg-white rounded-full transition-all duration-200" style={{ width: `${Math.max(5, uploadProgress)}%` }}></div></div>
                                <div className="flex justify-between items-center text-[9px] font-bold opacity-90"><span>جاري المعالجة...</span><span>{uploadProgress}%</span></div>
                            </div>
                    </div>
                </div>
            </div>
        )}

        <div ref={messagesEndRef} />
    </div>
  );
});
