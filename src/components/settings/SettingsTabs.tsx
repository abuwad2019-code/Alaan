import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, Shield, Camera, Mic, Bell, Check, Palette, ToggleRight, ToggleLeft, Image as ImageIcon, Upload, X, BellRing, MessageSquare, Zap, Globe, Music, Play, Square, Info, Laptop, Mail, ExternalLink, HelpCircle, ChevronDown, ChevronRight, WifiOff } from 'lucide-react';
import { TEXTS, RINGTONE_TEMPLATES } from '../../constants';

// --- Account Tab ---
export const SettingsAccountTab = ({
    expandedSection, setExpandedSection,
    pagerCode, setPagerCode,
    offlinePassword, setOfflinePassword,
    permissions, requestMediaPermission, notifSupported, requestNotifPermission
}: any) => (
  <div className="border border-slate-100 dark:border-slate-800 rounded-3xl overflow-hidden bg-slate-50/50 dark:bg-black/10">
      <button 
          onClick={() => setExpandedSection(expandedSection === 'account' ? null : 'account')}
          className="w-full flex items-center justify-between p-5 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors"
      >
          <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
                  <User size={20} />
              </div>
              <div className="text-right">
                  <h4 className="text-sm font-black text-slate-800 dark:text-white">إعدادات الحساب</h4>
                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">المعرف الشخصي وكلمة المرور</p>
              </div>
          </div>
          <ChevronDown size={20} className={`text-slate-400 transition-transform duration-300 ${expandedSection === 'account' ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
          {expandedSection === 'account' && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="p-5 pt-0 space-y-6 border-t border-slate-100 dark:border-slate-800 mt-2">
                      <div className="space-y-3 pt-4">
                          <label className="block text-[11px] font-black text-slate-500 dark:text-brand-muted uppercase tracking-widest">{TEXTS.SETTINGS.INPUT_LABEL}</label>
                          <div className="relative">
                              <input 
                                  type="text" value={pagerCode}
                                  onChange={(e) => setPagerCode(e.target.value.replace(/[^a-zA-Z0-9_\-\u0600-\u06FF\s]/g, ''))}
                                  placeholder="مثال: ahmed-vip"
                                  className="w-full bg-white dark:bg-black/20 border-2 border-slate-100 dark:border-slate-700 rounded-2xl px-5 py-4 text-xl font-black text-slate-800 dark:text-white focus:outline-none focus:border-amber-500 transition-all text-center placeholder:text-slate-200 dark:placeholder:text-slate-800"
                              />
                          </div>
                          <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center font-bold px-4">هذا الكود هو معرفك الخاص الذي يستخدمه الآخرون للاتصال بك.</p>
                      </div>
                      <div className="space-y-3">
                          <label className="block text-[11px] font-black text-slate-500 dark:text-brand-muted uppercase tracking-widest">كلمة مرور الشبكة المحلية (اختياري)</label>
                          <div className="relative">
                              <input 
                                  type="password" value={offlinePassword}
                                  onChange={(e) => setOfflinePassword(e.target.value)}
                                  placeholder="كلمة المرور"
                                  className="w-full bg-white dark:bg-black/20 border-2 border-slate-100 dark:border-slate-700 rounded-2xl px-5 py-4 text-xl font-black text-slate-800 dark:text-white focus:outline-none focus:border-amber-500 transition-all text-center placeholder:text-slate-200 dark:placeholder:text-slate-800"
                              />
                          </div>
                      </div>
                      <div className="space-y-4">
                          <label className="block text-[11px] font-black text-slate-500 dark:text-brand-muted uppercase tracking-widest flex items-center gap-2"><Shield size={14} /> أذونات النظام</label>
                          <div className="grid grid-cols-3 gap-3">
                              <button onClick={() => !permissions.camera && requestMediaPermission('video')} className={`flex flex-col items-center justify-center p-4 rounded-2xl border-2 transition-all ${permissions.camera ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-white dark:bg-black/20 border-slate-100 dark:border-slate-800 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                                  {permissions.camera ? <Check size={20} className="mb-2" /> : <Camera size={20} className="mb-2" />}
                                  <span className="text-[10px] font-black">الكاميرا</span>
                              </button>
                              <button onClick={() => !permissions.mic && requestMediaPermission('audio')} className={`flex flex-col items-center justify-center p-4 rounded-2xl border-2 transition-all ${permissions.mic ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-white dark:bg-black/20 border-slate-100 dark:border-slate-800 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                                   {permissions.mic ? <Check size={20} className="mb-2" /> : <Mic size={20} className="mb-2" />}
                                   <span className="text-[10px] font-black">المايك</span>
                              </button>
                              <button onClick={() => notifSupported && !permissions.notifications && requestNotifPermission()} disabled={!notifSupported} className={`flex flex-col items-center justify-center p-4 rounded-2xl border-2 transition-all ${!notifSupported ? 'opacity-50 cursor-not-allowed bg-slate-100 dark:bg-black/40 border-slate-200 dark:border-slate-800 text-slate-400' : permissions.notifications ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'bg-white dark:bg-black/20 border-slate-100 dark:border-slate-800 text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}>
                                   {permissions.notifications ? <Check size={20} className="mb-2" /> : <Bell size={20} className="mb-2" />}
                                   <span className="text-[10px] font-black">{notifSupported ? 'التنبيهات' : 'غير مدعوم'}</span>
                              </button>
                          </div>
                      </div>
                  </div>
              </motion.div>
          )}
      </AnimatePresence>
  </div>
);

// --- Appearance Tab ---
export const SettingsAppearanceTab = ({
    expandedSection, setExpandedSection,
    localIsDark, setLocalIsDark,
    chatBackground, setChatBackground, handleBgSelect
}: any) => (
  <div className="border border-slate-100 dark:border-slate-800 rounded-3xl overflow-hidden bg-slate-50/50 dark:bg-black/10">
      <button onClick={() => setExpandedSection(expandedSection === 'appearance' ? null : 'appearance')} className="w-full flex items-center justify-between p-5 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors">
          <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-purple-500/10 text-purple-500 flex items-center justify-center"><Palette size={20} /></div>
              <div className="text-right">
                  <h4 className="text-sm font-black text-slate-800 dark:text-white">المظهر والتخصيص</h4>
                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">الوضع الليلي وخلفيات الدردشة</p>
              </div>
          </div>
          <ChevronDown size={20} className={`text-slate-400 transition-transform duration-300 ${expandedSection === 'appearance' ? 'rotate-180' : ''}`} />
      </button>
      <AnimatePresence>
          {expandedSection === 'appearance' && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="p-5 pt-0 space-y-6 border-t border-slate-100 dark:border-slate-800 mt-2">
                      <div className="flex items-center justify-between p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800 mt-4">
                          <div className="flex items-center gap-3"><span className="text-sm font-bold text-slate-700 dark:text-slate-200">{TEXTS.SETTINGS.BACKGROUND_LABEL}</span></div>
                          <button onClick={() => setLocalIsDark(!localIsDark)} className="text-amber-500">
                              {localIsDark ? <ToggleRight size={36} /> : <ToggleLeft size={36} className="text-slate-300 dark:text-slate-700" />}
                          </button>
                      </div>
                      <div className="space-y-4">
                          <label className="block text-[11px] font-black text-slate-500 dark:text-brand-muted uppercase tracking-widest flex items-center gap-2"><ImageIcon size={14} /> خلفية الدردشة</label>
                          <div className="p-4 bg-white dark:bg-black/20 rounded-3xl border border-slate-100 dark:border-slate-800 space-y-4">
                              {chatBackground ? (
                                  <div className="relative aspect-video rounded-2xl overflow-hidden border-2 border-amber-500/30 shadow-inner">
                                      <img src={chatBackground} alt="Chat Background" className="w-full h-full object-cover" />
                                      <button onClick={() => setChatBackground(null)} className="absolute top-2 right-2 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors"><X size={16} /></button>
                                  </div>
                              ) : (
                                  <div className="aspect-video rounded-2xl border-2 border-dashed border-slate-100 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 gap-2">
                                      <ImageIcon size={32} className="opacity-20" />
                                      <span className="text-[10px] font-bold">لا توجد خلفية مخصصة</span>
                                  </div>
                              )}
                              <input type="file" id="chat-bg-input" accept="image/*" onChange={handleBgSelect} className="hidden" />
                              <button onClick={() => document.getElementById('chat-bg-input')?.click()} className="w-full py-3 bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl text-xs font-black text-slate-700 dark:text-slate-200 hover:border-amber-500 hover:text-amber-500 transition-all flex items-center justify-center gap-2 shadow-sm">
                                  <Upload size={14} />{chatBackground ? 'تغيير الخلفية' : 'اختيار صورة من المعرض'}
                              </button>
                          </div>
                      </div>
                  </div>
              </motion.div>
          )}
      </AnimatePresence>
  </div>
);

// --- Notifications Tab ---
export const SettingsNotificationsTab = ({
    expandedSection, setExpandedSection,
    msgSound, setMsgSound, showChatPreview, setShowChatPreview,
    offlineBackgroundMode, setOfflineBackgroundMode,
    onlineBackgroundMode, setOnlineBackgroundMode,
    pagerSchedule, setPagerSchedule,
    selectedRingtone, setSelectedRingtone,
    playingPreview, playPreview, stopPreview,
    customAudioData, handleFileSelect, fileInputRef
}: any) => (
  <div className="border border-slate-100 dark:border-slate-800 rounded-3xl overflow-hidden bg-slate-50/50 dark:bg-black/10">
      <button onClick={() => setExpandedSection(expandedSection === 'notifications' ? null : 'notifications')} className="w-full flex items-center justify-between p-5 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors">
          <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center"><Bell size={20} /></div>
              <div className="text-right">
                  <h4 className="text-sm font-black text-slate-800 dark:text-white">التنبيهات والأصوات</h4>
                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">نغمات الرنين والعمل في الخلفية</p>
              </div>
          </div>
          <ChevronDown size={20} className={`text-slate-400 transition-transform duration-300 ${expandedSection === 'notifications' ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
          {expandedSection === 'notifications' && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="p-5 pt-0 space-y-6 border-t border-slate-100 dark:border-slate-800 mt-2">
                       <div className="flex items-center justify-between p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800 mt-4">
                          <div className="flex items-center gap-3"><MessageSquare size={16} className="text-emerald-500" /><span className="text-sm font-bold text-slate-700 dark:text-slate-200">أصوات الرسائل</span></div>
                          <button onClick={() => setMsgSound(!msgSound)} className="text-amber-500">{msgSound ? <ToggleRight size={36} /> : <ToggleLeft size={36} className="text-slate-300 dark:text-slate-700" />}</button>
                      </div>
                      <div className="flex items-center justify-between p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-3"><Bell size={16} className="text-blue-500" /><div className="flex flex-col"><span className="text-sm font-bold text-slate-700 dark:text-slate-200">إشعارات الدردشة في الخلفية</span></div></div>
                          <button onClick={() => setShowChatPreview(!showChatPreview)} className="text-amber-500">{showChatPreview ? <ToggleRight size={36} /> : <ToggleLeft size={36} className="text-slate-300 dark:text-slate-700" />}</button>
                      </div>
                      <div className="space-y-3">
                          <div className="flex items-center justify-between p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-3"><Zap size={16} className="text-amber-500" /><span className="text-sm font-bold text-slate-700 dark:text-slate-200">العمل في الخلفية (أوفلاين)</span></div>
                              <button onClick={() => setOfflineBackgroundMode(!offlineBackgroundMode)} className="text-amber-500">{offlineBackgroundMode ? <ToggleRight size={36} /> : <ToggleLeft size={36} className="text-slate-300 dark:text-slate-700" />}</button>
                          </div>
                          <div className="flex items-center justify-between p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-3"><Globe size={16} className="text-blue-500" /><span className="text-sm font-bold text-slate-700 dark:text-slate-200">العمل في الخلفية (أونلاين)</span></div>
                              <button onClick={() => setOnlineBackgroundMode(!onlineBackgroundMode)} className="text-amber-500">{onlineBackgroundMode ? <ToggleRight size={36} /> : <ToggleLeft size={36} className="text-slate-300 dark:text-slate-700" />}</button>
                          </div>
                      </div>

                      <div className="space-y-4">
                          <div className="flex items-center justify-between">
                              <label className="block text-[11px] font-black text-slate-500 dark:text-brand-muted uppercase tracking-widest flex items-center gap-2"><BellRing size={14} /> جدولة العمل في الخلفية</label>
                              <button onClick={() => setPagerSchedule({ ...pagerSchedule, enabled: !pagerSchedule.enabled })} className="text-amber-500">{pagerSchedule.enabled ? <ToggleRight size={36} /> : <ToggleLeft size={36} className="text-slate-300 dark:text-slate-700" />}</button>
                          </div>
                          {pagerSchedule.enabled && (
                                <div className="space-y-3 pt-2">
                                    {['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'].map((dayName, index) => (
                                        <div key={index} className="p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{dayName}</span>
                                                <button onClick={() => {
                                                    const newSchedule = { ...pagerSchedule };
                                                    newSchedule.days[index.toString()].push({ start: '08:00', end: '16:00' });
                                                    setPagerSchedule(newSchedule);
                                                }} className="text-xs font-bold text-amber-500 hover:text-amber-600 bg-amber-50 dark:bg-amber-500/10 px-3 py-1 rounded-full">+ إضافة فترة</button>
                                            </div>
                                            {pagerSchedule.days[index.toString()].map((slot: any, slotIndex: number) => (
                                                <div key={slotIndex} className="flex items-center gap-2">
                                                    <input type="time" value={slot.start} onChange={(e) => { const n = {...pagerSchedule}; n.days[index.toString()][slotIndex].start = e.target.value; setPagerSchedule(n); }} className="flex-1 bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-center" />
                                                    <span className="text-slate-400">إلى</span>
                                                    <input type="time" value={slot.end} onChange={(e) => { const n = {...pagerSchedule}; n.days[index.toString()][slotIndex].end = e.target.value; setPagerSchedule(n); }} className="flex-1 bg-slate-50 dark:bg-black/40 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-center" />
                                                    <button onClick={() => { const n = {...pagerSchedule}; n.days[index.toString()].splice(slotIndex, 1); setPagerSchedule(n); }} className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl"><X size={16} /></button>
                                                </div>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                          )}
                      </div>

                      <div className="space-y-4">
                          <label className="block text-[11px] font-black text-slate-500 dark:text-brand-muted uppercase tracking-widest">نغمة الرنين</label>
                          <div className="space-y-3">
                              {RINGTONE_TEMPLATES.map((tpl) => {
                                  const isSelected = selectedRingtone === tpl.id;
                                  const isPlaying = playingPreview === tpl.id;
                                  const isCustom = tpl.id === 'custom';
                                  return (
                                      <div key={tpl.id} className="space-y-2">
                                          <div onClick={() => setSelectedRingtone(tpl.id)} className={`flex items-center p-4 rounded-2xl border-2 transition-all cursor-pointer ${isSelected ? `bg-${tpl.color}-500/5 border-${tpl.color}-500` : 'bg-white dark:bg-black/20 border-transparent hover:border-slate-100 dark:hover:border-slate-700'}`}>
                                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center mr-4 ${isSelected ? `bg-${tpl.color}-500 text-white` : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                                                  {isSelected ? <Check size={20} /> : (isCustom ? <Music size={20} /> : <div className={`w-3 h-3 rounded-full bg-${tpl.color}-500`} />)}
                                              </div>
                                              <div className="flex-1">
                                                  <h4 className={`text-sm font-black ${isSelected ? `text-${tpl.color}-600 dark:text-${tpl.color}-400` : 'text-slate-700 dark:text-slate-300'}`}>{tpl.label}</h4>
                                                  <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500">{tpl.desc}</p>
                                              </div>
                                              <button onClick={(e) => { e.stopPropagation(); isPlaying ? stopPreview() : playPreview(tpl.id); }} className={`p-2.5 rounded-xl transition-all ${isPlaying ? `bg-${tpl.color}-500 text-white` : 'text-slate-400 hover:text-slate-600 dark:hover:text-white bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700'}`}>
                                                  {isPlaying ? <Square size={16} fill="currentColor" /> : <Play size={16} />}
                                              </button>
                                          </div>
                                          {isCustom && isSelected && (
                                              <div className="mr-14">
                                                  <input type="file" ref={fileInputRef} accept="audio/*" onChange={handleFileSelect} className="hidden" />
                                                  <div className="flex flex-col gap-3 p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800">
                                                      <button onClick={() => fileInputRef.current?.click()} className="flex items-center gap-2 text-[11px] font-black text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 px-5 py-2.5 rounded-xl border border-slate-100 dark:border-slate-700"><Upload size={14} />{customAudioData ? 'تغيير النغمة' : TEXTS.SETTINGS.CUSTOM_FILE_BTN}</button>
                                                  </div>
                                              </div>
                                          )}
                                      </div>
                                  );
                              })}
                          </div>
                      </div>
                  </div>
              </motion.div>
          )}
      </AnimatePresence>
  </div>
);

// --- About Tab ---
export const SettingsAboutTab = ({
    expandedSection, setExpandedSection,
    activeFaq, setActiveFaq,
    showUserGuide, setShowUserGuide,
    setShowFeedbackForm
}: any) => (
  <div className="border border-slate-100 dark:border-slate-800 rounded-3xl overflow-hidden bg-slate-50/50 dark:bg-black/10">
      <button onClick={() => setExpandedSection(expandedSection === 'about' ? null : 'about')} className="w-full flex items-center justify-between p-5 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors">
          <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center"><Info size={20} /></div>
              <div className="text-right">
                  <h4 className="text-sm font-black text-slate-800 dark:text-white">حول التطبيق والمساعدة</h4>
                  <p className="text-[10px] font-bold text-slate-400">معلومات التطبيق، المطور، والدعم</p>
              </div>
          </div>
          <ChevronDown size={20} className={`text-slate-400 transition-transform duration-300 ${expandedSection === 'about' ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
          {expandedSection === 'about' && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="p-5 pt-0 space-y-4 border-t border-slate-100 dark:border-slate-800 mt-2">
                       <div className="space-y-3 pt-4">
                          <div className="flex items-center gap-2 text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest"><Laptop size={14} /> حول التطبيق</div>
                          <div className="p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3">
                              <div className="flex items-center gap-3">
                                  <div className="w-12 h-12 rounded-xl bg-amber-500 text-white flex items-center justify-center">
                                      <svg className="w-6 h-6" viewBox="0 0 512 512" fill="none"><path d="M 280 40 L 90 290 H 260 L 230 472 L 420 220 H 250 L 280 40 Z" stroke="currentColor" strokeWidth="40" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                  </div>
                                  <div><h5 className="text-sm font-black text-slate-800 dark:text-white">تطبيق الآن</h5><p className="text-[10px] font-bold text-slate-400">الإصدار 1.0.0</p></div>
                              </div>
                              <p className="text-xs font-bold text-slate-500 dark:text-slate-400 leading-relaxed">تطبيق "الآن" هو منصة تواصل فورية وآمنة تعتمد على تقنية الند للند (P2P). لا يتم تخزين أي رسائل على خوادم خارجية؛ بل تنتقل بياناتك مباشرة عبر قنوات مشفرة تشفيراً تاماً (E2EE) لضمان أقصى درجات الخصوصية.</p>
                          </div>
                      </div>

                      <div className="space-y-3">
                          <div className="flex items-center gap-2 text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest"><User size={14} /> حول المطور والتواصل</div>
                          <div className="p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-4">
                              <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                      <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center"><User size={20} /></div>
                                      <div><h5 className="text-sm font-black text-slate-800 dark:text-white">المهندس مشير المحسني</h5><p className="text-[10px] font-bold text-amber-500">مطور تطبيقات كاملة</p></div>
                                  </div>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                  <a href="mailto:mushiralmahsani0@gmail.com" className="flex items-center justify-center gap-2 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl text-[10px] font-black text-slate-600 dark:text-slate-300 hover:bg-amber-500 hover:text-white transition-all"><Mail size={14} />البريد الإلكتروني</a>
                                  <a href="https://www.facebook.com/share/1BLj4YS3gv/" target="_blank" className="flex items-center justify-center gap-2 p-3 bg-slate-50 dark:bg-slate-800 rounded-xl text-[10px] font-black text-slate-600 dark:text-slate-300 hover:bg-blue-600 hover:text-white transition-all"><ExternalLink size={14} />فيسبوك</a>
                              </div>
                          </div>
                      </div>

                      <div className="space-y-3">
                          <div className="flex items-center gap-2 text-[11px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest"><HelpCircle size={14} /> المساعدة والدعم</div>
                          <div className="p-4 bg-white dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800 space-y-3">
                              <div className="space-y-2">
                                  <button onClick={() => setActiveFaq(activeFaq === 0 ? null : 0)} className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">الأسئلة الشائعة</span>
                                      <ChevronDown size={14} className={`text-slate-400 transition-transform ${activeFaq !== null ? 'rotate-180' : ''}`} />
                                  </button>
                                  {activeFaq !== null && (
                                      <div className="p-2 space-y-3 animate-fade-in">
                                          {[
                                              { q: "ما هو تطبيق الآن؟", a: "تطبيق دردشة فوري وآمن يعتمد على تقنية الند للند (P2P) دون تخزين رسائلك." },
                                              { q: "كيف يعمل بدون إنترنت؟", a: "يعمل عبر الشبكة المحلية (Wi-Fi) حيث يكتشف الأجهزة القريبة تلقائياً." },
                                          ].map((item, idx) => (
                                              <div key={idx} className="border-b border-slate-100 dark:border-slate-800 pb-2 last:border-0">
                                                  <p className="text-[11px] font-black text-amber-500 mb-1">{item.q}</p><p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{item.a}</p>
                                              </div>
                                          ))}
                                      </div>
                                  )}
                              </div>
                              <div className="space-y-2">
                                  <button onClick={() => setShowUserGuide(!showUserGuide)} className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">دليل الاستخدام</span><ChevronDown size={14} className={`text-slate-400 transition-transform ${showUserGuide ? 'rotate-180' : ''}`} />
                                  </button>
                                  {showUserGuide && (
                                      <div className="p-3 space-y-4 animate-fade-in bg-white dark:bg-black/20 rounded-xl border border-slate-100 dark:border-slate-800">
                                           {/* online vs offline guide text */}
                                           <div className="space-y-2">
                                                <div className="flex items-center gap-2 text-[11px] font-black text-emerald-500"><Globe size={14} /> وضع الأونلاين (عبر الإنترنت):</div>
                                                <ul className="text-[10px] font-bold text-slate-500 dark:text-slate-400 space-y-1.5 list-disc list-inside pr-2">
                                                    <li><strong className="text-slate-600 dark:text-slate-300">للمناداة:</strong> استخدم "كود المناداة".</li>
                                                </ul>
                                            </div>
                                            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                                <div className="flex items-center gap-2 text-[11px] font-black text-amber-500"><WifiOff size={14} /> وضع الأوفلاين (الشبكة المحلية):</div>
                                                <ul className="text-[10px] font-bold text-slate-500 dark:text-slate-400 space-y-1.5 list-disc list-inside pr-2">
                                                    <li>اتصلوا بنفس الواي فاي.</li>
                                                </ul>
                                            </div>
                                      </div>
                                  )}
                              </div>
                              <button onClick={() => setShowFeedbackForm(true)} className="w-full flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">مراسلة المطور (اقتراحات/شكاوى)</span><ChevronRight size={14} className="text-slate-400" />
                              </button>
                          </div>
                      </div>
                  </div>
              </motion.div>
          )}
      </AnimatePresence>
  </div>
);
