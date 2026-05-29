import React, { useState, useRef, useEffect } from 'react';
import { Mic, Send, Paperclip, Camera, Smile, Keyboard as KeyboardIcon, Trash2, Loader2, X, Reply, Plus, Package } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { ChatMessage, MessageType, StickerCollection } from '../../types';
import { useAudioRecorder } from '../../hooks/useAudioRecorder';
import { useAudioContext } from '../../contexts/AudioContext';
import { DustExplosion } from '../DustExplosion';
import { TEXTS, EMOJI_CATEGORIES } from '../../constants';
import { settingsService } from '../../services/SettingsService';
import { RenderTextSticker } from './RenderTextSticker';

interface MessageInputProps {
  replyingTo: ChatMessage | null;
  setReplyingTo: (msg: ChatMessage | null) => void;
  editingMessage: ChatMessage | null;
  setEditingMessage: (msg: ChatMessage | null) => void;
  onSendMessage: (content: string | ArrayBuffer, type?: MessageType, extra?: any) => void;
  onEditMessage?: (id: string, newContent: string) => void;
  localStream: MediaStream | null;
  isProcessingFile: boolean;
  handleFileSelect: (e: React.ChangeEvent<HTMLInputElement>, replyTo?: any) => void;
  showEmojiPicker: boolean;
  setShowEmojiPicker: (show: boolean) => void;
  onSendReaction: (emoji: string) => void;
  dismissKeyboard: () => void;
  fileInputRef: React.RefObject<HTMLInputElement>;
  cameraInputRef: React.RefObject<HTMLInputElement>;
  onOpenStickerManager?: () => void;
}

export const MessageInput: React.FC<MessageInputProps> = React.memo(({
  replyingTo,
  setReplyingTo,
  editingMessage,
  setEditingMessage,
  onSendMessage,
  onEditMessage,
  isProcessingFile,
  handleFileSelect,
  showEmojiPicker,
  setShowEmojiPicker,
  onSendReaction,
  dismissKeyboard,
  fileInputRef,
  cameraInputRef,
  onOpenStickerManager
}) => {
  const [inputValue, setInputValue] = useState('');
  const [emojiMode, setEmojiMode] = useState<'type' | 'fly'>('fly');
  const [dragY, setDragY] = useState(0);
  const [explosion, setExplosion] = useState<{ x: number, y: number } | null>(null);
  const [isTrashExploded, setIsTrashExploded] = useState(false);
  const [stickerCollections, setStickerCollections] = useState<StickerCollection[]>([]);

  useEffect(() => {
    const updateStickers = () => {
        setStickerCollections(settingsService.get('stickerCollections') || []);
    };
    updateStickers();
    window.addEventListener('app-settings-changed', updateStickers);
    return () => window.removeEventListener('app-settings-changed', updateStickers);
  }, []);

  const audio = useAudioContext();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const startYRef = useRef<number>(0);
  const pressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const recordingStartTimeRef = useRef<number>(0);

  const { 
      isRecording, 
      isPreparing,
      recordingDuration, 
      startRecording, 
      stopRecording, 
      cancelRecording
  } = useAudioRecorder();

  useEffect(() => {
    const textArea = inputRef.current;
    if (textArea) {
        textArea.style.height = 'auto';
        const newHeight = Math.min(textArea.scrollHeight, 120);
        textArea.style.height = `${newHeight}px`;
    }
  }, [inputValue]);

  useEffect(() => {
    if (editingMessage) {
        setInputValue(editingMessage.content);
        inputRef.current?.focus();
    }
  }, [editingMessage]);

  useEffect(() => {
    if (replyingTo) {
        inputRef.current?.focus();
    }
  }, [replyingTo]);

  const prepareFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const replyData = replyingTo ? {
          id: replyingTo.id,
          sender: replyingTo.sender,
          type: replyingTo.type,
          content: replyingTo.type === MessageType.FILE ? (replyingTo.fileName || 'ملف') : replyingTo.content.substring(0, 100)
      } : undefined;
      handleFileSelect(e, replyData);
      setReplyingTo(null);
  };

  const handleSendMessage = (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!inputValue.trim()) return;

      const inputElement = inputRef.current;
      const wasEmojiPickerOpen = showEmojiPicker;

      if (editingMessage) {
          onEditMessage?.(editingMessage.id, inputValue);
          setEditingMessage(null);
      } else {
          const extraData: any = {};
          if (replyingTo) {
              extraData.replyTo = {
                  id: replyingTo.id,
                  sender: replyingTo.sender,
                  type: replyingTo.type,
                  content: replyingTo.type === MessageType.FILE ? (replyingTo.fileName || 'ملف') : replyingTo.content.substring(0, 100)
              };
          }
          onSendMessage(inputValue, MessageType.TEXT, extraData);
          setReplyingTo(null);
      }

      setInputValue('');

      if (!wasEmojiPickerOpen && inputElement) {
          inputElement.focus();
      }
  };

  const handleEmojiToggle = () => {
      if (showEmojiPicker) {
          setShowEmojiPicker(false);
          setTimeout(() => inputRef.current?.focus(), 100);
      } else {
          dismissKeyboard();
          setShowEmojiPicker(true);
      }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          handleSendMessage();
      }
  };

  const handleMainAction = (e?: React.FormEvent) => {
      e?.preventDefault();
      if (inputValue.trim()) {
          handleSendMessage();
      } else {
          if (navigator.vibrate) navigator.vibrate(50);
      }
  };

  const handleMicDown = () => {
      if (inputValue.trim()) return;
      if (navigator.vibrate) navigator.vibrate(50);

      setDragY(0);
      recordingStartTimeRef.current = Date.now();
      startRecording();

      pressTimerRef.current = setTimeout(() => {
          pressTimerRef.current = null;
      }, 200);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
      if (!isRecording && !isPreparing && !pressTimerRef.current) return;
      
      if (isRecording || isPreparing) {
          e.stopPropagation();
          const currentY = e.clientY;
          const diff = currentY - startYRef.current;
          
          if (diff > 0) return;
          
          setDragY(diff);
      }
  };

  const handleMicUp = async (shouldSend: boolean, e?: React.PointerEvent) => {
      if (inputValue.trim()) return;

      if (pressTimerRef.current) {
          clearTimeout(pressTimerRef.current);
          pressTimerRef.current = null;
          cancelRecording();
          if (navigator.vibrate) navigator.vibrate([50, 50, 50]);
          return;
      }

      if (shouldSend) {
          const duration = Date.now() - recordingStartTimeRef.current;
          if (duration < 500) {
               cancelRecording();
               if (navigator.vibrate) navigator.vibrate([50, 50]);
          } else {
              const audioBlob = await stopRecording();
              if (audioBlob) {
                  const buffer = await audioBlob.arrayBuffer();
                  const mimeType = audioBlob.type || 'audio/webm';
                  const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
                  onSendMessage(buffer, MessageType.FILE, { fileName: `voice_message.${ext}`, fileType: mimeType });
              }
          }
      } else {
          cancelRecording();
          if (navigator.vibrate) navigator.vibrate(50);
          
          if (dragY < -100 && e) {
              setExplosion({ x: e.clientX, y: e.clientY });
              setIsTrashExploded(true);
              audio.playSoundEffect('delete');
              setTimeout(() => setIsTrashExploded(false), 1000);
          }
      }
      setDragY(0);
  };

  const renderRecordingUI = () => {
      const isCancelled = dragY < -100;

      return (
          <div className={`flex items-center w-full h-full px-4 animate-fade-in transition-colors duration-300 ${isCancelled ? 'bg-rose-500/20' : ''}`}>
              <div className="flex items-center gap-2 text-rose-500 animate-pulse min-w-[80px]">
                  <div className={`w-2 h-2 rounded-full ${isCancelled ? 'bg-white' : 'bg-rose-500'}`}></div>
                  <span className={`font-mono font-bold text-base ${isCancelled ? 'text-white' : 'text-rose-500'}`}>
                      {new Date(recordingDuration * 1000).toISOString().substr(14, 5)}
                  </span>
              </div>
              
              <div className="flex-1 flex items-center justify-center pr-2 overflow-hidden relative h-full">
                  <div 
                      className="flex items-center gap-2 text-white/50 text-[10px] font-bold uppercase tracking-widest transition-all duration-200"
                      style={{ 
                          opacity: isCancelled ? 0 : 1 + (dragY * 0.01),
                          transform: `translateY(${dragY * 0.1}px)`
                      }}
                  >
                      <span className="animate-bounce">↑</span>
                      <span>اسحب للأعلى للإلغاء</span>
                  </div>
              </div>
          </div>
      );
  };

  return (
    <React.Fragment>
      <div className="flex flex-col relative bg-brand-light dark:bg-black border-t border-black/5 dark:border-white/10 z-50" onClick={(e) => e.stopPropagation()}>
          {(isRecording || isPreparing) && !isTrashExploded && (
              <div 
                className="absolute left-0 right-0 bottom-[80px] flex justify-end px-6 pointer-events-none z-0"
                style={{ opacity: Math.min(Math.abs(dragY) / 100, 1) }}
              >
                  <div className={`
                    w-16 h-16 rounded-full flex items-center justify-center transition-all duration-300
                    ${dragY < -100 ? 'bg-rose-500 scale-125 shadow-[0_0_30px_rgba(244,63,94,0.6)] animate-shake' : 'bg-black/50 border border-white/10'}
                  `}>
                      <Trash2 size={32} className={`transition-all duration-300 ${dragY < -100 ? 'text-white animate-bounce' : 'text-rose-500'}`} />
                  </div>
              </div>
          )}

          <div className="flex flex-col gap-2 p-2 pt-1 relative z-10">
              {replyingTo && !isRecording && !editingMessage && (
                  <div className="flex items-center justify-between bg-brand-lightSurface dark:bg-slate-800 border border-black/5 dark:border-white/10 rounded-2xl p-2 animate-fade-in shadow-xl mx-1 mb-1 border-r-4 border-r-emerald-500">
                      <div className="flex flex-col overflow-hidden mr-1">
                          <span className="text-emerald-500 dark:text-emerald-400 text-[10px] font-bold mb-0.5 flex items-center gap-1">
                              <Reply size={10} /> الرد على {replyingTo.sender === 'me' ? 'نفسك' : 'الطرف الآخر'}
                          </span>
                          <span className="text-brand-textDark/70 dark:text-slate-300 text-[10px] font-bold truncate flex items-center gap-1">
                              {replyingTo.type === MessageType.FILE && <Paperclip size={10} />}
                              {replyingTo.type === MessageType.FILE ? (replyingTo.fileName || 'ملف') : replyingTo.content}
                          </span>
                      </div>
                      <button onClick={() => setReplyingTo(null)} className="p-1.5 text-brand-textDark/50 dark:text-slate-400 hover:text-brand-textDark dark:hover:text-white bg-black/5 dark:bg-white/5 rounded-full">
                          <X size={14} />
                      </button>
                  </div>
              )}

              {editingMessage && !isRecording && (
                  <div className="flex items-center justify-between bg-brand-lightSurface dark:bg-slate-800 border border-black/5 dark:border-white/10 rounded-2xl p-2 animate-fade-in shadow-xl mx-1 mb-1 border-r-4 border-r-blue-500">
                      <div className="flex flex-col overflow-hidden mr-1">
                          <span className="text-blue-500 dark:text-blue-400 text-[10px] font-bold mb-0.5 flex items-center gap-1">
                              تعديل الرسالة
                          </span>
                          <span className="text-brand-textDark/70 dark:text-slate-300 text-[10px] font-bold truncate flex items-center gap-1">
                              {editingMessage.content}
                          </span>
                      </div>
                      <button onClick={() => { setEditingMessage(null); setInputValue(''); }} className="p-1.5 text-brand-textDark/50 dark:text-slate-400 hover:text-brand-textDark dark:hover:text-white bg-black/5 dark:bg-white/5 rounded-full">
                          <X size={14} />
                      </button>
                  </div>
              )}
          
              <div className="w-full flex items-end gap-2 relative">
              {isRecording || isPreparing ? (
                  <div className="flex-1 bg-brand-lightSurface dark:bg-slate-800 border border-black/5 dark:border-white/10 rounded-[2rem] flex items-center overflow-hidden touch-none select-none relative h-[48px] mr-2">
                      {isPreparing ? (
                           <div className="flex items-center gap-3 px-6 w-full animate-pulse">
                               <Loader2 size={18} className="animate-spin text-rose-500" />
                               <span className="text-xs font-bold text-rose-500/80">جاري التحضير...</span>
                           </div>
                      ) : renderRecordingUI()}
                  </div>
              ) : (
                  <React.Fragment>
                      <input type="file" ref={fileInputRef} className="hidden" onChange={prepareFileSelect} multiple={true}/>
                      <input type="file" ref={cameraInputRef} className="hidden" accept="image/*" capture="environment" onChange={prepareFileSelect} />

                      <div className="flex-1 bg-black/5 dark:bg-white/10 border border-black/5 dark:border-white/5 rounded-[1.5rem] flex items-end relative transition-all focus-within:bg-black/10 dark:focus-within:bg-white/15 focus-within:border-black/10 dark:focus-within:border-white/20">
                          <button 
                              type="button" 
                              onClick={handleEmojiToggle} 
                              className="p-2 m-1 text-brand-textDark/50 dark:text-white/50 hover:text-brand-textDark dark:hover:text-white transition-colors rounded-full active:bg-black/5 dark:active:bg-white/10 h-[40px] w-[40px] flex items-center justify-center shrink-0"
                          >
                              {showEmojiPicker ? <KeyboardIcon size={20} /> : <Smile size={20} />}
                          </button>

                          <textarea
                              ref={inputRef}
                              value={inputValue}
                              onChange={(e) => setInputValue(e.target.value)}
                              onKeyDown={handleKeyDown}
                              placeholder={replyingTo ? "ردك..." : TEXTS.SESSION.TYPE_PLACEHOLDER}
                              className="flex-1 bg-transparent text-brand-textDark dark:text-white placeholder-brand-textDark/50 dark:placeholder-white/30 font-bold px-2 py-3 focus:outline-none resize-none text-sm max-h-[120px] min-h-[48px]"
                              rows={1}
                              style={{ height: '48px' }}
                              onFocus={() => setShowEmojiPicker(false)}
                          />
                          
                          {!inputValue.trim() && (
                              <React.Fragment>
                                  <button 
                                      type="button" 
                                      onClick={() => fileInputRef.current?.click()} 
                                      disabled={isProcessingFile} 
                                      className="p-2 m-1 mr-0 text-brand-textDark/50 dark:text-white/50 hover:text-brand-textDark dark:hover:text-white transition-colors rounded-full active:bg-black/5 dark:active:bg-white/10 h-[40px] w-[40px] flex items-center justify-center shrink-0"
                                  >
                                      {isProcessingFile ? <Loader2 size={20} className="animate-spin text-emerald-500 dark:text-emerald-400" /> : <Paperclip size={20} />}
                                  </button>
                                  <button 
                                      type="button" 
                                      onClick={() => cameraInputRef.current?.click()} 
                                      className="p-2 m-1 mr-0 text-brand-textDark/50 dark:text-white/50 hover:text-brand-textDark dark:hover:text-white transition-colors rounded-full active:bg-black/5 dark:active:bg-white/10 h-[40px] w-[40px] flex items-center justify-center shrink-0"
                                  >
                                      <Camera size={20} />
                                  </button>
                              </React.Fragment>
                          )}
                      </div>
                  </React.Fragment>
              )}

              <button
                  type="button"
                  onPointerDown={(e) => {
                      if (!inputValue.trim()) {
                          try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
                          startYRef.current = e.clientY;
                          handleMicDown();
                      }
                  }}
                  onPointerMove={handlePointerMove}
                  onPointerUp={(e) => {
                      if (!inputValue.trim()) {
                          try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {}
                          e.preventDefault();
                          handleMicUp(dragY > -100, e);
                      }
                  }}
                  onPointerCancel={(e) => {
                      if (!inputValue.trim()) {
                          try { e.currentTarget.releasePointerCapture(e.pointerId); } catch (err) {}
                          handleMicUp(false);
                      }
                  }}
                  onContextMenu={(e) => {
                      e.preventDefault();
                  }}
                  onClick={(e) => {
                      if (inputValue.trim()) {
                          handleMainAction(e);
                      }
                  }}
                  style={{ transform: dragY ? `translateY(${dragY}px)` : 'none' }}
                  className={`p-3 rounded-full shadow-lg h-[48px] w-[48px] flex items-center justify-center shrink-0 touch-none select-none ${
                      dragY ? 'transition-none' : 'transition-all duration-200'
                  } ${
                      inputValue.trim() 
                          ? 'bg-emerald-500 text-brand-dark hover:bg-emerald-400' 
                          : (isRecording || isPreparing)
                              ? 'bg-rose-500 text-white scale-110 shadow-rose-500/50 z-50' 
                              : 'bg-emerald-500 text-brand-dark hover:bg-emerald-400'
                  }`}
              >
                  {inputValue.trim() ? (
                      <Send size={22} className="ml-0.5" />
                  ) : (isRecording || isPreparing) ? (
                      <Mic size={24} className={dragY < -100 ? "animate-bounce" : "animate-pulse"} />
                  ) : (
                      <Mic size={24} className="animate-fade-in" />
                  )}
              </button>
          </div>
      </div>
  </div>
  
  {showEmojiPicker && (
          <div 
              className="w-full h-[300px] bg-brand-lightSurface/95 dark:bg-slate-800/95 border-t border-black/5 dark:border-white/10 flex flex-col animate-slide-up transition-all duration-300"
              onClick={(e) => e.stopPropagation()}
          >
              <div className="flex bg-black/5 dark:bg-black/20 p-2 shrink-0 gap-2 items-center">
                  <button 
                      onClick={() => setEmojiMode('fly')} 
                      className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${emojiMode === 'fly' ? 'bg-emerald-500 text-brand-dark' : 'bg-black/5 dark:bg-white/5 text-brand-textDark/70 dark:text-slate-400'}`}
                  >
                      تفاعل طائر
                  </button>
                  <button 
                      onClick={() => setEmojiMode('type')} 
                      className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold transition-all ${emojiMode === 'type' ? 'bg-emerald-500 text-brand-dark' : 'bg-black/5 dark:bg-white/5 text-brand-textDark/70 dark:text-slate-400'}`}
                  >
                      كتابة
                  </button>
                  <button 
                    onClick={onOpenStickerManager}
                    className="p-1.5 bg-emerald-500/10 text-emerald-500 rounded-lg hover:bg-emerald-500/20 transition-all border border-emerald-500/20"
                    title="إدارة الملصقات"
                  >
                    <Plus size={16} />
                  </button>
              </div>
              <div className="flex-1 overflow-y-auto p-2 no-scrollbar">
                  {/* Custom Sticker Collections */}
                  {stickerCollections.map(col => (
                    <div key={col.id} className="mb-4">
                        <h4 className="text-[10px] font-bold text-emerald-500 mb-2 px-1 flex items-center gap-1">
                            <Package size={10} /> {col.name}
                        </h4>
                        <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 lg:grid-cols-12 gap-2">
                            {col.stickers.map(sticker => (
                                <button
                                    key={sticker.id}
                                    onClick={() => {
                                        if (emojiMode === 'fly') {
                                            // Prepend type if it's not emoji to handle it in FloatingEmojiLayer
                                            const content = sticker.type === 'emoji' ? sticker.content : `${sticker.type}:${sticker.content}`;
                                            onSendReaction(content);
                                        } else {
                                            if (sticker.type === 'emoji') {
                                                setInputValue(prev => prev + sticker.content);
                                            } else if (sticker.type === 'text') {
                                                let toInsert = sticker.content;
                                                try {
                                                    if (sticker.content.trim().startsWith('{') && sticker.content.trim().endsWith('}')) {
                                                        const parsed = JSON.parse(sticker.content);
                                                        if (parsed && typeof parsed === 'object') {
                                                            toInsert = parsed.text1 || '';
                                                        }
                                                    }
                                                } catch (e) {}
                                                setInputValue(prev => prev + toInsert);
                                            }
                                        }
                                    }}
                                    className="aspect-square flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-xl transition-colors border border-white/5 overflow-hidden p-1"
                                >
                                    {sticker.type === 'emoji' && <span className="text-xl">{sticker.content}</span>}
                                    {sticker.type === 'text' && <RenderTextSticker content={sticker.content} scale={0.45} className="w-full h-full text-[6px] flex items-center justify-center shadow-none border" />}
                                    {sticker.type === 'icon' && (() => {
                                        const IconComp = (LucideIcons as any)[sticker.content];
                                        return IconComp ? <IconComp size={20} className="text-emerald-500" /> : null;
                                    })()}
                                    {sticker.type === 'image' && <img src={sticker.content} alt="sticker" className="w-8 h-8 object-contain" />}
                                </button>
                            ))}
                        </div>
                    </div>
                  ))}

                  {/* Standard Emojis */}
                  {Object.entries(EMOJI_CATEGORIES).map(([category, emojis]) => (
                      <div key={category} className="mb-4">
                          <h4 className="text-[10px] font-bold text-slate-400 mb-2 px-1">{category}</h4>
                          <div className="grid grid-cols-8 sm:grid-cols-10 md:grid-cols-12 lg:grid-cols-14 xl:grid-cols-16 gap-2">
                              {emojis.map(emoji => (
                                  <button
                                      key={emoji}
                                      onClick={() => {
                                          if (emojiMode === 'fly') {
                                              onSendReaction(emoji);
                                          } else {
                                              setInputValue(prev => prev + emoji);
                                          }
                                      }}
                                      className="aspect-square flex items-center justify-center text-xl hover:bg-white/10 rounded-lg transition-colors"
                                  >
                                      {emoji}
                                  </button>
                              ))}
                          </div>
                      </div>
                  ))}
              </div>
          </div>
      )}

      {explosion && (
          <DustExplosion 
            x={explosion.x} 
            y={explosion.y} 
            onComplete={() => setExplosion(null)} 
          />
      )}
    </React.Fragment>
  );
});
