import React, { useState, useRef, useCallback } from 'react';
import { ChatMessage, MessageType } from '../../types';
import { FileText, Loader2, Check, CheckCheck, Paperclip, Forward, Share2, Copy, Edit2, Trash2, Eye, Download } from 'lucide-react';
import { SwipeableMessage } from './SwipeableMessage';
import { saveFile, shareImage } from '../../utils/fileUtils';
import { openFileNatively } from '../../utils/fileOpener';
import { useAppContext } from '../../contexts/AppContext';
import { useMediaContext } from '../../contexts/MediaContext';
import { Share } from '@capacitor/share';
import { motion, AnimatePresence } from 'framer-motion';

interface MessageBubbleProps {
  msg: ChatMessage;
  onDeleteRequest: (id: string) => void;
  onReply: (msg: ChatMessage) => void;
  onForward?: (msg: ChatMessage) => void;
  onEditRequest?: (msg: ChatMessage) => void;
  peerName?: string;
  selectedMessageId?: string | null;
  selectedMessageIds?: string[];
  onSelectRequest?: (msg: ChatMessage | null) => void;
  onToggleSelect?: (msg: ChatMessage) => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({ 
    msg, 
    onDeleteRequest, 
    onReply, 
    onForward, 
    onEditRequest,
    peerName,
    selectedMessageId,
    selectedMessageIds = [],
    onSelectRequest,
    onToggleSelect
}) => {
  const { showToast } = useAppContext();
  const [showActions, setShowActions] = useState(false);
  const [menuPosition, setMenuPosition] = useState<'top' | 'bottom'>('top');
  const longPressTimer = useRef<NodeJS.Timeout | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const isMe = msg.sender === 'me';
  const hasReply = !!msg.replyTo;
  const isSelected = selectedMessageId === msg.id || selectedMessageIds.includes(msg.id);
  const isSelectionActive = selectedMessageIds.length > 0 || !!selectedMessageId;
  const { setIsAudioPlaying } = useMediaContext();

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (msg.isDeleted) return;
    // Check position to decide menu placement
    if (bubbleRef.current) {
        const rect = bubbleRef.current.getBoundingClientRect();
        // If message is in top 250px of viewport, show menu below
        if (rect.top < 250) {
            setMenuPosition('bottom');
        } else {
            setMenuPosition('top');
        }
    }

    longPressTimer.current = setTimeout(() => {
      if (navigator.vibrate) navigator.vibrate(50);
      if (onToggleSelect) {
        onToggleSelect(msg);
      } else if (onSelectRequest) {
        onSelectRequest(msg);
      } else {
        setShowActions(true);
      }
    }, 600);
  }, [msg, onToggleSelect, onSelectRequest]);

  const handleBubbleClick = useCallback((e: React.MouseEvent) => {
    if (msg.isDeleted) return;
    if (isSelectionActive) {
      e.stopPropagation();
      if (onToggleSelect) {
        onToggleSelect(msg);
      } else if (onSelectRequest) {
        if (selectedMessageId === msg.id) {
          onSelectRequest(null);
        } else {
          onSelectRequest(msg);
        }
      }
    }
  }, [isSelectionActive, selectedMessageId, msg, onToggleSelect, onSelectRequest]);

  const handlePointerUp = useCallback(() => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  }, []);

  const handleCopy = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(msg.content);
    showToast('تم نسخ النص', 'success');
    setShowActions(false);
  }, [msg.content, showToast]);

  const handleShare = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await Share.share({
        text: msg.content,
        title: 'مشاركة الرسالة'
      });
    } catch (e) {
      if (navigator.share) {
        navigator.share({ text: msg.content });
      }
    }
    setShowActions(false);
  }, [msg.content]);

  const handleEdit = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    onEditRequest?.(msg);
    setShowActions(false);
  }, [msg, onEditRequest]);

  React.useEffect(() => {
    if (showActions) {
      const closeMenu = () => setShowActions(false);
      window.addEventListener('click', closeMenu);
      return () => window.removeEventListener('click', closeMenu);
    }
  }, [showActions]);

  const handleShareFile = async () => {
    if (msg.type === MessageType.FILE && msg.content) {
        const text = "تم مشاركة الملف من تطبيق الآن بإمكانك تثبيته لديك من خلال الرابط";
        await saveFile(msg.content, msg.fileName || 'file', msg.fileType, true, text);
    }
  };

  const handleSaveFile = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (msg.type === MessageType.FILE && msg.content) {
        await saveFile(msg.content, msg.fileName || 'file', msg.fileType, false);
        showToast(`تم حفظ الملف ${msg.fileName} بنجاح في جهازك عبر تطبيق الآن`, 'success');
    }
  };

  const handleOpenFile = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (isSelectionActive) {
      if (onToggleSelect) {
        onToggleSelect(msg);
      } else if (onSelectRequest) {
        if (selectedMessageId === msg.id) {
          onSelectRequest(null);
        } else {
          onSelectRequest(msg);
        }
      }
      return;
    }
    if (msg.type === MessageType.FILE && msg.content) {
        await openFileNatively(msg.content, msg.fileName || 'file', msg.fileType || 'application/octet-stream');
    }
  };

  const renderStatus = (status?: 'pending' | 'sent' | 'delivered' | 'read') => {
      if (!status || status === 'pending') return <Loader2 size={12} className="animate-spin opacity-50" />;
      if (status === 'sent') return <Check size={12} className="opacity-50" />;
      if (status === 'delivered') return <CheckCheck size={12} className="text-emerald-300 dark:text-emerald-400" />;
      if (status === 'read') return <CheckCheck size={12} className="text-blue-400 dark:text-blue-300" />;
      return null;
  };

  const renderMessageContent = (msg: ChatMessage, isMe: boolean) => {
    if (msg.isDeleted) {
        return (
            <div className="flex items-center gap-2 opacity-50 italic select-none py-0.5">
                <Trash2 size={15} className="opacity-60 shrink-0" />
                <p className="text-sm font-medium leading-relaxed">
                    {msg.deletedBy === 'me' 
                        ? "لقد حذفتَ أنت هذه الرسالة" 
                        : (msg.deletedBy === 'peer' 
                            ? "لقد تم حذف هذه الرسالة" 
                            : (isMe ? "لقد حذفتَ أنت هذه الرسالة" : "لقد تم حذف هذه الرسالة"))}
                </p>
            </div>
        );
    }

    if (msg.type !== MessageType.FILE || !msg.fileType) {
        return <p className="text-sm md:text-[15px] font-medium leading-relaxed whitespace-pre-wrap">{msg.content}</p>;
    }

    const isImage = msg.fileType.startsWith('image/');
    const isVideo = msg.fileType.startsWith('video/');
    const isAudio = msg.fileType.startsWith('audio/');

    if (isImage) {
        return (
            <div className="relative group cursor-pointer" onClick={handleOpenFile}>
                <img 
                    src={msg.content} 
                    className="max-w-full max-h-80 object-cover rounded-xl select-none shadow-sm" 
                    alt={msg.fileName} 
                    draggable={false} 
                    referrerPolicy="no-referrer"
                />
                <div className="absolute inset-0 bg-black/10 group-hover:bg-black/0 transition-colors rounded-xl flex items-center justify-center">
                    <Eye size={24} className="text-white opacity-0 group-hover:opacity-100 transition-opacity drop-shadow-md" />
                </div>
            </div>
        );
    }

    if (isVideo) {
        return (
            <div className="relative group">
                <video src={msg.content} controls className="max-w-full rounded-xl select-none shadow-sm" style={{ maxHeight: '320px' }} draggable={false}>
                    متصفحك لا يدعم عرض الفيديو.
                </video>
            </div>
        );
    }

    if (isAudio) {
        return (
            <div className="w-[280px] sm:w-[320px] relative group p-1">
                <div className="flex items-center gap-3 mb-2">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${isMe ? 'bg-white/20' : 'bg-emerald-500/10 text-emerald-500'}`}>
                        <FileText size={18} />
                    </div>
                    <p className="font-semibold truncate text-xs flex-1">{msg.fileName}</p>
                </div>
                <audio 
                    src={msg.content} 
                    controls 
                    className="w-full h-10"
                    onPlay={() => setIsAudioPlaying(true)}
                    onPause={() => setIsAudioPlaying(false)}
                    onEnded={() => setIsAudioPlaying(false)}
                >
                    متصفحك لا يدعم تشغيل الصوت.
                </audio>
            </div>
        );
    }

    return (
        <div className="min-w-[220px] flex flex-col gap-2 cursor-pointer" onClick={handleOpenFile}>
            <div className="flex items-center gap-3 p-1">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${isMe ? 'bg-white/20' : 'bg-emerald-500/10'}`}>
                    <FileText size={20} className={isMe ? 'text-white' : 'text-emerald-600'} />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="font-semibold truncate text-sm mb-0.5">{msg.fileName}</p>
                    <p className="text-[10px] opacity-70 font-medium tracking-tight">{msg.fileSize} • {msg.fileType ? msg.fileType.split('/')[1].toUpperCase() : 'FILE'}</p>
                </div>
                <div className={`p-2 rounded-full ${isMe ? 'bg-white/10' : 'bg-black/5 hover:bg-black/10'} transition-colors`}>
                    <Download size={16} />
                </div>
            </div>
        </div>
    );
  };

  return (
    <div className={`flex w-full ${isMe ? 'justify-start' : 'justify-end'} items-center gap-2 animate-fade-in relative group transition-all duration-300 py-1.5 border-r-4 ${isSelected ? 'bg-emerald-500/10 dark:bg-emerald-500/20 border-emerald-500 px-3' : 'border-transparent px-3'} ${showActions ? 'z-[200]' : 'z-10'}`}>
        <SwipeableMessage msg={msg} onSwipe={msg.isDeleted ? () => {} : onReply} isMe={isMe}>
        <AnimatePresence>
            {showActions && (
                <motion.div 
                    initial={{ opacity: 0, scale: 0.95, y: menuPosition === 'top' ? 10 : -10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: menuPosition === 'top' ? 10 : -10 }}
                    transition={{ duration: 0.1, ease: "easeOut" }}
                    className={`absolute ${isMe ? 'right-0' : 'left-0'} ${menuPosition === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'} flex flex-col min-w-[150px] bg-white dark:bg-slate-900 rounded-2xl shadow-[0_15px_50px_rgba(0,0,0,0.25)] border border-black/5 dark:border-white/10 p-1.5 z-[100] overflow-hidden`}
                >
                    {msg.type === MessageType.TEXT ? (
                        <>
                            {isMe && (
                                <>
                                    <button onClick={handleEdit} className="w-full px-4 py-3 text-sm font-semibold text-brand-textDark dark:text-white hover:bg-black/5 dark:hover:bg-white/5 rounded-xl flex items-center justify-between transition-colors text-right">
                                        <span>تعديل</span>
                                        <Edit2 size={16} className="text-blue-500" />
                                    </button>
                                    <div className="h-[1px] bg-black/5 dark:bg-white/5 mx-2" />
                                </>
                            )}
                            <button onClick={handleCopy} className="w-full px-4 py-3 text-sm font-semibold text-brand-textDark dark:text-white hover:bg-black/5 dark:hover:bg-white/5 rounded-xl flex items-center justify-between transition-colors text-right">
                                <span>نسخ</span>
                                <Copy size={16} className="text-emerald-500" />
                            </button>
                            <div className="h-[1px] bg-black/5 dark:bg-white/5 mx-2" />
                            <button onClick={handleShare} className="w-full px-4 py-3 text-sm font-semibold text-brand-textDark dark:text-white hover:bg-black/5 dark:hover:bg-white/5 rounded-xl flex items-center justify-between transition-colors text-right">
                                <span>مشاركة</span>
                                <Share2 size={16} className="text-indigo-500" />
                            </button>
                        </>
                    ) : (
                        <>
                            <button onClick={handleOpenFile} className="w-full px-4 py-3 text-sm font-semibold text-brand-textDark dark:text-white hover:bg-black/5 dark:hover:bg-white/5 rounded-xl flex items-center justify-between transition-colors text-right">
                                <span>فتح الملف</span>
                                <Eye size={16} className="text-blue-500" />
                            </button>
                            <div className="h-[1px] bg-black/5 dark:bg-white/5 mx-2" />
                            <button onClick={handleSaveFile} className="w-full px-4 py-3 text-sm font-semibold text-brand-textDark dark:text-white hover:bg-black/5 dark:hover:bg-white/5 rounded-xl flex items-center justify-between transition-colors text-right">
                                <span>تحميل</span>
                                <Download size={16} className="text-emerald-500" />
                            </button>
                            <div className="h-[1px] bg-black/5 dark:bg-white/5 mx-2" />
                            <button onClick={handleShareFile} className="w-full px-4 py-3 text-sm font-semibold text-brand-textDark dark:text-white hover:bg-black/5 dark:hover:bg-white/5 rounded-xl flex items-center justify-between transition-colors text-right">
                                <span>مشاركة</span>
                                <Share2 size={16} className="text-indigo-500" />
                            </button>
                        </>
                    )}
                    {isMe && (
                        <>
                            <div className="h-[1px] bg-black/5 dark:bg-white/5 mx-2" />
                            <button 
                                onClick={() => { setShowActions(false); onDeleteRequest?.(msg.id); }} 
                                className="w-full px-4 py-3 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 rounded-xl flex items-center justify-between transition-colors text-right"
                            >
                                <span>حذف</span>
                                <Trash2 size={16} />
                            </button>
                        </>
                    )}
                </motion.div>
            )}
        </AnimatePresence>
            
            <div 
                ref={bubbleRef}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onContextMenu={(e) => { if (showActions) e.preventDefault(); }}
                onClick={handleBubbleClick}
                className={`max-w-[85%] md:max-w-[70%] flex flex-col rounded-2xl border select-none transition-all duration-300 ${msg.isDeleted ? 'pointer-events-none shadow-none cursor-default' : 'shadow-[0_2px_15px_-3px_rgba(0,0,0,0.1),0_4px_6px_-2px_rgba(0,0,0,0.05)] active:scale-[0.98] cursor-pointer'} ${isSelected ? 'ring-2 ring-emerald-500/60 dark:ring-emerald-400/60 scale-[1.015]' : 'border-black/5 dark:border-white/5'} ${
                    msg.isDeleted
                        ? (isMe 
                            ? 'bg-emerald-800/15 border-emerald-500/10 text-white/50 rounded-tr-none' 
                            : 'bg-black/5 dark:bg-slate-800/35 border-black/5 dark:border-white/5 text-brand-textDark/45 dark:text-white/40 rounded-tl-none')
                        : (isMe 
                            ? (isSelected ? 'bg-emerald-800 dark:bg-emerald-900 border-emerald-500 text-white rounded-tr-none' : 'bg-emerald-600 text-white rounded-tr-none') 
                            : (isSelected ? 'bg-slate-200 dark:bg-slate-900 border-emerald-500 text-brand-textDark dark:text-gray-100 rounded-tl-none' : 'bg-white dark:bg-slate-800 text-brand-textDark dark:text-white rounded-tl-none'))
                }`}
            >
                {hasReply && !msg.isDeleted && (
                    <div className={`mb-1 mt-1 mx-1 p-2 rounded-xl relative overflow-hidden flex flex-col gap-0.5 ${isMe ? 'bg-black/20' : 'bg-black/5 dark:bg-white/5'}`}>
                        <div className={`absolute top-0 bottom-0 right-0 w-1 ${isMe ? 'bg-white/40' : 'bg-emerald-500'}`} />
                        <span className={`text-[10px] font-semibold ${isMe ? 'text-emerald-100' : 'text-emerald-500'}`}>{msg.replyTo?.sender === 'me' ? 'أنت' : (peerName || 'الطرف الآخر')}</span>
                        <div className="text-[11px] opacity-90 truncate font-semibold flex items-center gap-1.5">
                            {msg.replyTo?.type === MessageType.FILE && <Paperclip size={10} />}
                            <span className="truncate">{msg.replyTo?.content}</span>
                        </div>
                    </div>
                )}
                <div className="px-3 py-2.5 relative">
                    {isSelectionActive && !msg.isDeleted && (
                        <div className="absolute inset-0 z-50 cursor-pointer" />
                    )}
                    {renderMessageContent(msg, isMe)}
                </div>
                <div className="px-3 pb-1.5 flex justify-end items-center gap-1.5 opacity-60">
                    {msg.isEdited && !msg.isDeleted && (
                        <span className={`text-[9.5px] font-semibold leading-none ml-1.5 px-1 py-0.5 rounded ${isMe ? 'text-emerald-100/90 bg-white/10' : 'text-slate-500 dark:text-slate-400 bg-black/5 dark:bg-white/5'}`}>تم تعديلها</span>
                    )}
                    <span className="text-[9px] font-mono font-semibold">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                    {isMe && !msg.isDeleted && renderStatus(msg.status)}
                </div>
            </div>
        </SwipeableMessage>
    </div>
  );
};
