import React from 'react';
import { ShieldCheck, Mic, MicOff, Clock, Wifi, SignalHigh, SignalLow, Phone, Video, PhoneOff, LogOut, VideoOff, X, Copy, Edit2, Share2, Trash2, Eye, Download, ArrowRight, RefreshCw } from 'lucide-react';
import { APP_NAME } from '../../constants';
import { RemotePeerData, ChatMessage, MessageType } from '../../types';
import { Share } from '@capacitor/share';
import { saveFile } from '../../utils/fileUtils';
import { openFileNatively } from '../../utils/fileOpener';
import { useAppContext } from '../../contexts/AppContext';

interface SessionHeaderProps {
  remotePeer: RemotePeerData | null;
  peerName?: string;
  sessionDuration: string;
  isRelayMode?: boolean;
  callState?: string;
  callType?: 'audio' | 'video' | null;
  onAudioCall?: () => void;
  onVideoCall?: () => void;
  onEndCall?: () => void;
  onEndSession?: () => void;
  isAudioEnabled?: boolean;
  isVideoEnabled?: boolean;
  onToggleAudio?: (enabled: boolean) => void;
  onToggleVideo?: (enabled: boolean) => void;
  onFlipCamera?: () => void;
  selectedMessages?: ChatMessage[];
  onClearSelection?: () => void;
  onDeleteMessages?: (ids: string[]) => void;
  onEditMessage?: (msg: ChatMessage) => void;
}

export const SessionHeader = React.memo<SessionHeaderProps>(({ 
    remotePeer, 
    peerName,
    sessionDuration, 
    isRelayMode,
    callState,
    callType,
    onAudioCall,
    onVideoCall,
    onEndCall,
    onEndSession,
    isAudioEnabled,
    isVideoEnabled,
    onToggleAudio,
    onToggleVideo,
    onFlipCamera,
    selectedMessages = [],
    onClearSelection,
    onDeleteMessages,
    onEditMessage
}) => {
  const { showToast } = useAppContext();
  const getSignalInfo = (quality?: 'Good' | 'Poor' | 'Disconnected') => {
      if (callState === 'idle' || !callState) return { icon: <Wifi size={10} className="text-emerald-400" />, text: 'متصل' };
      if (isRelayMode) return { icon: <Wifi size={10} className="text-emerald-400" />, text: 'مشفر' };
      if (quality === 'Disconnected') return { icon: <Wifi size={10} className="text-rose-600 animate-ping" />, text: 'منقطع' };
      if (quality === 'Poor') return { icon: <SignalLow size={10} className="text-rose-500" />, text: 'ضعيف' };
      if (quality === 'Good') return { icon: <SignalHigh size={10} className="text-emerald-400" />, text: 'ممتاز' };
      return { icon: <Wifi size={10} className="text-slate-400" />, text: 'فحص' };
  };

  const getIdentityBadge = () => {
    if (!remotePeer?.identityStatus) return null;
    
    switch (remotePeer.identityStatus) {
      case 'trusted':
        return (
          <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20" title="تم التحقق من هوية هذا الجهاز بنجاح">
            <ShieldCheck size={11} className="stroke-[2.5]" />
            <span className="text-[8px] font-black">موثوق</span>
          </div>
        );
      case 'new_peer':
        return (
          <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20" title="جهاز جديد - تم حفظ البصمة الرقمية لهذا الجهاز بنجاح">
            <ShieldCheck size={11} className="stroke-[2.5]" />
            <span className="text-[8px] font-black">جديد</span>
          </div>
        );
      case 'untrusted_key_changed':
        return (
          <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 animate-pulse" title="تحذير: مفتاح الهوية الرقمية لهذا الجهاز تغير بشكل غير متوقع!">
            <ShieldCheck size={11} className="stroke-[3]" />
            <span className="text-[8px] font-black">تحذير هوية</span>
          </div>
        );
      case 'pending':
      default:
        return null;
    }
  };

  const signal = getSignalInfo(remotePeer?.quality);

  if (selectedMessages && selectedMessages.length > 0) {
    const hasFile = selectedMessages.some(m => m.type === MessageType.FILE);
    const isSingle = selectedMessages.length === 1;
    const selectedMessage = selectedMessages[0];

    return (
      <div className="px-4 py-2 flex justify-between items-center bg-slate-900/95 dark:bg-slate-900/95 text-white sticky top-0 z-[100] border-b border-white/5 shadow-md transition-all duration-300 animate-fade-in rounded-2xl">
        <div className="flex items-center gap-4">
            {/* WhatsApp style back/deselect arrow */}
            <button 
                onClick={onClearSelection} 
                className="p-2 hover:bg-white/10 active:scale-95 transition-all rounded-full flex items-center justify-center"
                title="إلغاء التحديد"
            >
                <ArrowRight size={22} className="text-white" />
            </button>
            
            {/* WhatsApp selection count */}
            <span className="font-sans font-bold text-lg text-white select-none">{selectedMessages.length}</span>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
            {/* Edit Option */}
            {isSingle && selectedMessage.sender === 'me' && selectedMessage.type === MessageType.TEXT && onEditMessage && (
                <button 
                    onClick={() => {
                        onEditMessage(selectedMessage);
                        onClearSelection?.();
                    }}
                    className="p-2 hover:bg-white/10 active:scale-95 transition-all rounded-full flex items-center justify-center"
                    title="تعديل الرسالة"
                >
                    <Edit2 size={18} className="text-white" />
                </button>
            )}

            {/* Copy Option */}
            {isSingle && selectedMessage.type === MessageType.TEXT && (
                <button 
                    onClick={() => {
                        navigator.clipboard.writeText(selectedMessage.content);
                        showToast('تم نسخ نص الرسالة بنجاح', 'success');
                        onClearSelection?.();
                    }}
                    className="p-2 hover:bg-white/10 active:scale-95 transition-all rounded-full flex items-center justify-center"
                    title="نسخ النص"
                >
                    <Copy size={18} className="text-white" />
                </button>
            )}

            {/* Open File Option */}
            {isSingle && selectedMessage.type === MessageType.FILE && (
                <button 
                    onClick={async () => {
                        if (selectedMessage.content) {
                            await openFileNatively(selectedMessage.content, selectedMessage.fileName || 'file', selectedMessage.fileType || 'application/octet-stream');
                        }
                    }}
                    className="p-2 hover:bg-white/10 active:scale-95 transition-all rounded-full flex items-center justify-center"
                    title="فتح الملف"
                >
                    <Eye size={18} className="text-white" />
                </button>
            )}

            {/* Download File Option */}
            {hasFile && (
                <button 
                    onClick={async () => {
                        const fileMessages = selectedMessages.filter(m => m.type === MessageType.FILE);
                        let countSaved = 0;
                        for (const file of fileMessages) {
                            if (file.content) {
                                await saveFile(file.content, file.fileName || 'file', file.fileType, false);
                                countSaved++;
                            }
                        }
                        if (countSaved > 0) {
                            showToast(
                              countSaved > 1 
                                ? `تم حفظ عدد ${countSaved} ملفات بنجاح` 
                                : `تم حفظ الملف بنجاح`, 
                              'success'
                            );
                        }
                        onClearSelection?.();
                    }}
                    className="p-2 hover:bg-white/10 active:scale-95 transition-all rounded-full flex items-center justify-center"
                    title="تحميل الملف"
                >
                    <Download size={18} className="text-white" />
                </button>
            )}

            {/* Share Option */}
            <button 
                onClick={async () => {
                    try {
                        const fileMessages = selectedMessages.filter(m => m.type === MessageType.FILE);
                        if (fileMessages.length > 0) {
                            // Share files
                            for (const file of fileMessages) {
                                if (file.content) {
                                    const text = "تم مشاركة الملف من تطبيق الآن بإمكانك تثبيته لديك من خلال الرابط";
                                    await saveFile(file.content, file.fileName || 'file', file.fileType, true, text);
                                }
                            }
                        } else {
                            const combinedText = selectedMessages.map(m => m.content).join('\n\n');
                            await Share.share({
                                text: combinedText,
                                title: 'مشاركة الرسائل'
                            });
                        }
                    } catch (e) {
                        if (navigator.share) {
                            const combinedText = selectedMessages.map(m => m.content).join('\n\n');
                            navigator.share({ text: combinedText });
                        }
                    }
                    onClearSelection?.();
                }}
                className="p-2 hover:bg-white/10 active:scale-95 transition-all rounded-full flex items-center justify-center"
                title="مشاركة"
            >
                <Share2 size={18} className="text-white" />
            </button>

            {/* Delete Option */}
            {onDeleteMessages && (
                <button 
                    onClick={() => {
                        const ids = selectedMessages.map(m => m.id);
                        onDeleteMessages(ids);
                        onClearSelection?.();
                    }}
                    className="p-2 text-rose-300 hover:bg-white/10 hover:text-white active:scale-95 transition-all rounded-full flex items-center justify-center"
                    title="حذف الرسالة"
                >
                    <Trash2 size={18} />
                </button>
            )}
        </div>
      </div>
    );
  }

  return (
      <div className="px-4 py-2 flex justify-between items-center bg-white/80 dark:bg-slate-900/80 backdrop-blur-md sticky top-0 z-[100] border-b border-black/5 dark:border-white/5">
        <div className="flex items-center gap-3">
            {/* Peer Avatar */}
            <div className={`w-10 h-10 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 relative ring-2 ring-white dark:ring-slate-800`}>
                <span className="text-white font-black text-sm">{peerName ? peerName.substring(0, 1).toUpperCase() : 'U'}</span>
                {/* Online Indicator Dot */}
                <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full border-2 border-white dark:border-slate-800 shadow-sm" />
            </div>

            <div className="flex flex-col items-start font-sans">
                <div className="flex items-center gap-1.5 leading-none">
                    <h3 className="font-black text-sm text-brand-textDark dark:text-brand-text leading-tight">{peerName || APP_NAME}</h3>
                    {getIdentityBadge()}
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                    {signal.icon}
                    <span className={`text-[9px] font-black tracking-tight ${remotePeer?.quality === 'Poor' ? 'text-rose-500' : 'text-emerald-500/80'}`}>{signal.text}</span>
                    <span className="text-[9px] font-black text-brand-textDark/30 dark:text-white/30">•</span>
                    <span className="text-[9px] font-mono font-black text-brand-textDark/50 dark:text-white/50">{sessionDuration}</span>
                </div>
            </div>
        </div>

        <div className="flex items-center gap-2">
            {/* Call Controls */}
            <div className="flex items-center gap-2">
                {callState === 'idle' && (
                    <>
                        <button onClick={onAudioCall} className="w-12 h-12 flex items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-all active:scale-95 shadow-sm">
                            <Phone size={22} strokeWidth={2.5} />
                        </button>
                        <button onClick={onVideoCall} className="w-12 h-12 flex items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-all active:scale-95 shadow-sm">
                            <Video size={22} strokeWidth={2.5} />
                        </button>
                    </>
                )}
                {callState !== 'idle' && callState !== undefined && (
                    <>
                        {onToggleAudio && (
                            <button onClick={() => onToggleAudio(!isAudioEnabled)} className={`w-12 h-12 flex items-center justify-center rounded-full transition-all active:scale-95 shadow-sm ${isAudioEnabled ? 'bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' : 'bg-rose-500/10 text-rose-500 hover:bg-rose-500/20'}`}>
                                {isAudioEnabled ? <Mic size={22} strokeWidth={2.5} /> : <MicOff size={22} strokeWidth={2.5} />}
                            </button>
                        )}
                        {onToggleVideo && callType !== 'audio' && (
                            <button onClick={() => onToggleVideo(!isVideoEnabled)} className={`w-12 h-12 flex items-center justify-center rounded-full transition-all active:scale-95 shadow-sm ${isVideoEnabled ? 'bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20' : 'bg-rose-500/10 text-rose-500 hover:bg-rose-500/20'}`}>
                                {isVideoEnabled ? <Video size={22} strokeWidth={2.5} /> : <VideoOff size={22} strokeWidth={2.5} />}
                            </button>
                        )}
                        {onFlipCamera && isVideoEnabled && callType !== 'audio' && (
                            <button onClick={onFlipCamera} className="w-12 h-12 flex items-center justify-center rounded-full bg-slate-500/10 text-slate-600 dark:text-slate-300 hover:bg-slate-500/20 transition-all active:scale-95 shadow-sm animate-fade-in" title="تبديل الكاميرا">
                                <RefreshCw size={22} strokeWidth={2.5} />
                            </button>
                        )}
                    </>
                )}

                {callState === 'idle' ? (
                    <button onClick={onEndSession} className="w-12 h-12 flex items-center justify-center rounded-full bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-all active:scale-95 shadow-sm" title="إنهاء الجلسة">
                        <LogOut size={22} strokeWidth={2.5} />
                    </button>
                ) : (
                    <button onClick={onEndCall} className="w-12 h-12 flex items-center justify-center rounded-full bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition-all active:scale-95 shadow-sm border-2 border-rose-500/20" title="إنهاء المكالمة">
                        <PhoneOff size={22} strokeWidth={2.5} />
                    </button>
                )}
            </div>
        </div>
      </div>
  );
});
