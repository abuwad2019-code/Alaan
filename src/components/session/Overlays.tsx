import React from 'react';
import { Loader2, Video, Mic, PhoneOff, AlertCircle, Phone } from 'lucide-react';
import { BaseSessionContext, MessageType } from '../../types';
import { ExitConfirmation } from './overlays/ExitConfirmation';
import { DeleteMessageConfirmation } from './overlays/DeleteMessageConfirmation';
import { OfflineCallOverlay } from './overlays/OfflineCallOverlay';
import { EndCallConfirmation } from './overlays/EndCallConfirmation';

interface OverlaysProps {
  activeSession: BaseSessionContext;
  isOfflineMode: boolean;
  media: any;
  showExitConfirmation: boolean;
  setShowExitConfirmation: (show: boolean) => void;
  showEndCallConfirmation: boolean;
  setShowEndCallConfirmation: (show: boolean) => void;
  messageToDelete?: string | null;
  setMessageToDelete?: (id: string | null) => void;
  messagesToDelete?: string[];
  setMessagesToDelete?: (ids: string[]) => void;
  onEndSession: () => void;
  isDirectAudioCall?: boolean;
}

export const Overlays: React.FC<OverlaysProps> = React.memo(({
  activeSession,
  isOfflineMode,
  media,
  showExitConfirmation,
  setShowExitConfirmation,
  showEndCallConfirmation,
  setShowEndCallConfirmation,
  messageToDelete = null,
  setMessageToDelete,
  messagesToDelete = [],
  setMessagesToDelete,
  onEndSession,
  isDirectAudioCall
}) => {
  const deleteList = messagesToDelete && messagesToDelete.length > 0
    ? messagesToDelete
    : (messageToDelete ? [messageToDelete] : []);
  const isDeleteOpen = deleteList.length > 0;
  return (
    <div className={`absolute inset-0 z-[110] pointer-events-none`}>
        {activeSession.isReconnecting && !activeSession.isRelayMode && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 animate-fade-in pointer-events-auto">
                <div className="bg-brand-surface border border-white/10 rounded-3xl p-6 flex flex-col items-center shadow-2xl">
                    <Loader2 size={32} className="text-rose-500 animate-spin mb-4" />
                    <h3 className="text-lg font-black text-white mb-1">انقطع الاتصال</h3>
                    <p className="text-brand-muted text-xs font-bold">جاري محاولة إعادة الاتصال...</p>
                </div>
            </div>
        )}

        <div className="pointer-events-auto">
            <ExitConfirmation 
                isOpen={showExitConfirmation} 
                onConfirm={() => { setShowExitConfirmation(false); onEndSession(); }} 
                onCancel={() => setShowExitConfirmation(false)} 
            />

            <EndCallConfirmation
                isOpen={showEndCallConfirmation}
                onConfirm={() => { 
                    setShowEndCallConfirmation(false); 
                    activeSession.sendMessage?.('تم إنهاء المكالمة، يمكنك البقاء في الدردشة.', MessageType.SYSTEM);
                    activeSession.endCall?.(); 
                }}
                onCancel={() => setShowEndCallConfirmation(false)}
            />

            <DeleteMessageConfirmation 
                isOpen={isDeleteOpen} 
                count={deleteList.length}
                onConfirm={() => {
                    deleteList.forEach(id => {
                        activeSession.deleteMessage(id);
                    });
                    if (setMessagesToDelete) {
                        setMessagesToDelete([]);
                    } else if (setMessageToDelete) {
                        setMessageToDelete(null);
                    }
                }} 
                onCancel={() => {
                    if (setMessagesToDelete) {
                        setMessagesToDelete([]);
                    } else if (setMessageToDelete) {
                        setMessageToDelete(null);
                    }
                }} 
            />

            {isOfflineMode && !isDirectAudioCall && (
                <OfflineCallOverlay 
                    callState={activeSession.callState || 'idle'} 
                    callType={activeSession.callType || null}
                    isPeerRinging={activeSession.isPeerRinging}
                    onAccept={() => activeSession.acceptCallRequest?.()}
                    onReject={() => activeSession.rejectCallRequest?.()}
                    onEnd={() => activeSession.endCall?.()}
                />
            )}

            {/* Media Loading Overlay removed to allow background camera switching without interrupting the user */}

            {/* Permission Error Overlay */}
            {media.permissionError && (
                <div className="fixed inset-0 z-[120] bg-black/95 flex flex-col items-center justify-center p-6 text-center">
                    <div className="w-20 h-20 bg-rose-500/20 rounded-full flex items-center justify-center mb-6">
                        <AlertCircle className="text-rose-500" size={48} />
                    </div>
                    <h3 className="text-2xl font-bold text-white mb-4">خطأ في الأذونات</h3>
                    <p className="text-white/80 mb-8 max-w-md leading-relaxed">
                        {media.permissionError}
                    </p>
                    <div className="flex flex-col gap-3 w-full max-w-xs">
                        <button 
                            onClick={() => {
                                media.setPermissionError(null);
                                if (!activeSession.isRelayMode) {
                                    if ((activeSession as any).isVideoCall) media.toggleVideo(true);
                                    else media.toggleAudio(true);
                                }
                            }}
                            className="w-full py-4 bg-emerald-500 text-brand-dark font-bold rounded-2xl hover:bg-emerald-600 transition-all active:scale-95"
                        >
                            إعادة المحاولة
                        </button>
                        
                        <button 
                            onClick={() => {
                                media.setPermissionError(null);
                                if (!activeSession.isRelayMode) {
                                    onEndSession();
                                }
                            }}
                            className="w-full py-4 bg-white/10 text-white font-bold rounded-2xl hover:bg-white/20 transition-all active:scale-95 border border-white/10"
                        >
                            إلغاء
                        </button>
                    </div>
                </div>
            )}

            {/* Outgoing Call Request Overlay (Online Mode) */}
            {activeSession.outgoingCallRequest && !isOfflineMode && (
                <div className="absolute inset-0 z-[120] flex flex-col items-center justify-center bg-slate-900/95 animate-fade-in pointer-events-auto">
                    <div className="w-24 h-24 bg-emerald-500/20 rounded-full flex items-center justify-center mb-6 animate-pulse">
                        {activeSession.outgoingCallRequest === 'video' ? <Video size={40} className="text-emerald-500" /> : <Mic size={40} className="text-emerald-500" />}
                    </div>
                    <h2 className="text-2xl font-black text-white mb-2">
                        {activeSession.isPeerRinging ? 'جاري الرنين...' : 'جاري الطلب...'}
                    </h2>
                    <p className="text-brand-muted mb-12">يرجى الانتظار حتى يرد الطرف الآخر</p>
                    <button 
                        onClick={() => activeSession.endCall?.()} 
                        className="w-16 h-16 bg-rose-500 rounded-full flex items-center justify-center shadow-lg shadow-rose-500/30 active:scale-95 transition-transform"
                    >
                        <PhoneOff size={28} className="text-white" />
                    </button>
                </div>
            )}

            {/* Incoming Call Request Overlay (Relay/Online Mode) */}
            {activeSession.incomingCallRequest && !isOfflineMode && (
                <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-950/95" />
                    <div className="relative w-full max-w-sm flex flex-col items-center animate-fade-in">
                        <div className="w-32 h-32 rounded-full bg-emerald-500/10 flex items-center justify-center mb-8 animate-pulse">
                            <div className="w-24 h-24 rounded-full bg-emerald-500 flex items-center justify-center text-brand-dark shadow-2xl shadow-emerald-500/40">
                                {activeSession.incomingCallRequest === 'video' ? <Video size={48} /> : <Phone size={48} />}
                            </div>
                        </div>
                        
                        <h3 className="text-3xl font-black text-white mb-3 text-center">
                            مكالمة {activeSession.incomingCallRequest === 'video' ? 'فيديو' : 'صوتية'}
                        </h3>
                        <p className="text-slate-400 text-center mb-16 font-medium">
                            الطرف الآخر يطلب التحدث معك الآن
                        </p>

                        <div className="flex gap-12 w-full justify-center">
                            <button 
                                onClick={() => activeSession.rejectCallRequest?.()} 
                                className="w-20 h-20 rounded-full bg-rose-500 flex items-center justify-center text-white shadow-xl shadow-rose-500/20 hover:bg-rose-600 transition-all active:scale-90"
                            >
                                <PhoneOff size={32} />
                            </button>
                            <button 
                                onClick={() => {
                                    activeSession.acceptCallRequest?.();
                                }} 
                                className="w-20 h-20 rounded-full bg-emerald-500 flex items-center justify-center text-brand-dark shadow-xl shadow-emerald-500/20 hover:bg-emerald-600 transition-all active:scale-90"
                            >
                                <Phone size={32} />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    </div>
  );
});
