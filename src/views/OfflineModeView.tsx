import React, { useState, useEffect } from 'react';
import { useOfflineSessionContext } from '../contexts/OfflineSessionContext';
import { Button } from '../components/Button';
import { ArrowRight, Search, Smartphone, User, X, ShieldCheck, PhoneCall, Loader2, Eye, EyeOff, Hash, Copy, CheckCircle2 } from 'lucide-react';
import { NativeSettings, AndroidSettings } from 'capacitor-native-settings';
import { motion, AnimatePresence } from 'framer-motion';
import { settingsService } from '../services/SettingsService';

interface OfflineModeViewProps {
  onCancel: () => void;
  initialMode?: 'devices';
}

export const OfflineModeView = React.memo(({ onCancel, initialMode = 'devices' }: OfflineModeViewProps) => {
  const { 
      discoveredPeers, 
      startDiscovery, 
      isScanningSubnet,
      scanSubnet,
      requestConnection,
      connectionError,
      setConnectionError,
      setSessionIntent
  } = useOfflineSessionContext();

  const [userName, setUserName] = useState(() => settingsService.get('offlineUserName') || settingsService.get('pagerCode') || 'مستخدم مجهول');
  const [isVisible, setIsVisible] = useState(() => settingsService.get('offlineVisibility'));
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  
  useEffect(() => {
    const handleSettingsUpdate = (e: any) => {
        const { key, value } = e.detail;
        if (key === 'offlineUserName' || key === 'pagerCode') {
            setUserName(value || settingsService.get('pagerCode') || 'مستخدم مجهول');
        }
        if (key === 'offlineVisibility') {
            setIsVisible(value);
        }
    };
    window.addEventListener('app-settings-changed', handleSettingsUpdate as any);
    return () => window.removeEventListener('app-settings-changed', handleSettingsUpdate as any);
  }, []);

  // Password Prompt State
  const [pendingPeer, setPendingPeer] = useState<{ip: string, name: string} | null>(null);
  const [inputPassword, setInputPassword] = useState('');
  const [pendingPeerIntent, setPendingPeerIntent] = useState<string | undefined>(undefined);

  const copyToClipboard = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Filtered Peers: Hide hidden devices unless searching by their exact code
  const filteredPeers = discoveredPeers.filter(peer => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return peer.isVisible !== false; // Only show visible peers if no search
    
    const matchesName = peer.name.toLowerCase().includes(query);
    // Support matching both discovery code (Short) and device ID (Long - as fallback)
    const matchesCode = peer.discoveryCode?.toLowerCase() === query;
    const matchesId = peer.deviceId?.toLowerCase() === query;
    const isHidden = peer.isVisible === false;

    if (isHidden) {
      return matchesCode || matchesId; // Hidden devices only show up on exact match
    }
    return matchesName || matchesCode || matchesId;
  });

  const toggleVisibility = async () => {
    const nextValue = !isVisible;
    await settingsService.set('offlineVisibility', nextValue);
    // Restart discovery to broadcast new visibility immediately
    startDiscovery();
  };

  const handleConnectPeer = (peer: {ip: string, name: string, hasPassword?: boolean, isBusy?: boolean}, intent?: string) => {
      if (peer.isBusy) return;
      if (peer.hasPassword) {
          setPendingPeer(peer);
          setPendingPeerIntent(intent);
          setInputPassword('');
      } else {
          setSessionIntent(intent === 'direct_audio' ? 'direct_audio_caller' : null);
          requestConnection(peer.ip, userName, undefined, intent);
      }
  };

  const submitPassword = () => {
      if (pendingPeer) {
          setSessionIntent(pendingPeerIntent === 'direct_audio' ? 'direct_audio_caller' : null);
          requestConnection(pendingPeer.ip, userName, inputPassword, pendingPeerIntent);
          setPendingPeer(null);
          setPendingPeerIntent(undefined);
      }
  };

  const handleRefresh = async () => {
      await startDiscovery();
  };

  return (
    <div className="flex flex-col h-full bg-amber-50 dark:bg-slate-900 animate-fade-in p-6 overflow-hidden" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}>
      <div className="w-full max-w-4xl mx-auto flex flex-col h-full overflow-hidden">
        <div className="flex items-center justify-between mb-8">
            <div className="flex items-center">
                <button onClick={onCancel} className="p-2 rounded-full bg-white dark:bg-slate-800 shadow-sm text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors">
                    <ArrowRight size={24} />
                </button>
                <h1 className="text-2xl md:text-3xl font-black text-slate-800 dark:text-white mr-4">الشبكة المحلية</h1>
            </div>
            <div className="flex items-center gap-2 text-amber-500 bg-amber-100 dark:bg-amber-900/30 px-3 py-1.5 rounded-full text-sm font-bold animate-pulse">
                <Search size={16} />
                <span>جاري البحث...</span>
            </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-6">
          <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-amber-100 dark:border-amber-900/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-amber-500 rounded-full flex items-center justify-center text-white">
                      <User size={20} />
                  </div>
                  <div>
                      <p className="text-[10px] text-slate-400">{isVisible ? 'جهازك مرئي الآن باسم:' : 'جهازك مخفي الآن باسم:'}</p>
                      <p className="font-bold text-slate-800 dark:text-white">{userName}</p>
                      {!isVisible && (
                        <div className="flex items-center gap-1.5 mt-0.5">
                           <div className="flex items-center gap-1 text-[9px] font-mono font-bold text-amber-600 bg-amber-50 dark:bg-amber-900/40 px-2 py-0.5 rounded-lg border border-amber-100 dark:border-amber-800">
                              <Hash size={10} />
                              <span>CODE: {settingsService.get('offlineDiscoveryCode')}</span>
                           </div>
                           <button 
                              onClick={() => copyToClipboard(settingsService.get('offlineDiscoveryCode') || '')}
                              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors text-slate-400 hover:text-amber-500"
                              title="نسخ رمز الاكتشاف"
                           >
                              {copied ? <CheckCircle2 size={12} className="text-green-500" /> : <Copy size={12} />}
                           </button>
                        </div>
                      )}
                  </div>
              </div>
              <div className="flex items-center gap-2">
                  <button 
                    onClick={toggleVisibility}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${isVisible ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'}`}
                  >
                    {isVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                    <span>{isVisible ? 'مرئي' : 'مخفي'}</span>
                  </button>
                  <div className="text-right hidden sm:block">
                      <p className="text-[10px] text-slate-400">الحالة:</p>
                      <p className="font-bold text-[10px] text-amber-500">نشط {settingsService.get('offlinePassword') ? '(محمي)' : ''}</p>
                  </div>
              </div>
          </div>

          {/* Search Bar */}
              <div className="relative group">
                <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-amber-500 transition-colors" size={18} />
                <input 
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث بالاسم أو رمز الاكتشاف (CODE)..."
                  className="w-full pl-4 pr-12 py-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10 transition-all font-bold text-slate-800 dark:text-white"
                />
            {searchQuery && (
                <button 
                    onClick={() => setSearchQuery('')}
                    className="absolute left-4 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-full transition-colors"
                >
                    <X size={14} className="text-slate-400" />
                </button>
            )}
          </div>

          <div className="space-y-4">
              <div className="flex items-center justify-between px-2">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">الأجهزة المكتشفة تلقائياً</h3>
                  <div className="flex items-center gap-3">
                      <button 
                          onClick={scanSubnet}
                          disabled={isScanningSubnet}
                          className={`text-[10px] font-bold flex items-center gap-1 hover:underline transition-all ${isScanningSubnet ? 'text-slate-400 animate-pulse' : 'text-amber-500'}`}
                      >
                          {isScanningSubnet ? (
                            <>
                              <Loader2 className="w-2 h-2 animate-spin" />
                              جاري البحث العميق...
                            </>
                          ) : (
                            <>
                              <Search size={10} />
                              بحث عميق (Subnet Scan)
                            </>
                          )}
                      </button>
                      <button 
                          onClick={handleRefresh}
                          className="text-[10px] text-amber-500 font-bold flex items-center gap-1 hover:underline"
                      >
                          <Search size={10} />
                          تحديث
                      </button>
                  </div>
              </div>

              {filteredPeers.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-48 text-slate-400 space-y-4">
                      <Smartphone size={48} className="opacity-20" />
                      <p className="text-sm">{searchQuery ? 'لا توجد نتائج للبحث' : 'لم يتم العثور على أجهزة تلقائياً'}</p>
                  </div>
              ) : (
                  filteredPeers.map((peer, idx) => (
                      <div 
                          key={idx}
                          className="bg-white dark:bg-slate-800 p-4 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 flex items-center justify-between hover:border-amber-500 transition-colors group"
                      >
                          <div className="flex items-center gap-4">
                              <div className="w-12 h-12 bg-amber-50 dark:bg-slate-700 rounded-full flex items-center justify-center group-hover:bg-amber-100 transition-colors">
                                  <Smartphone size={24} className="text-amber-500" />
                              </div>
                              <div>
                                  <div className="flex items-center gap-2">
                                      <h3 className="font-bold text-slate-800 dark:text-white">{peer.name}</h3>
                                      {peer.hasPassword && <ShieldCheck size={14} className="text-amber-500" />}
                                      {peer.isBusy && (
                                        <div className="flex items-center gap-1 bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full text-[9px] font-black uppercase">
                                          <span>مشغول</span>
                                        </div>
                                      )}
                                  </div>
                                  <p className="text-[10px] text-slate-400 mt-1">
                                    {peer.isBusy ? 'في جلسة أخرى حالياً' : 'متوفر للاتصال'}
                                  </p>
                              </div>
                          </div>
                          <div className="flex flex-col gap-2">
                              <Button 
                                variant={peer.isBusy ? "secondary" : "primary"} 
                                disabled={peer.isBusy}
                                onClick={(e) => { e.stopPropagation(); handleConnectPeer(peer, 'chat'); }}
                                className="text-sm px-4 py-2"
                              >
                                  {peer.isBusy ? 'مشغول' : 'طلب جلسة'}
                              </Button>
                              <Button 
                                variant="secondary" 
                                disabled={peer.isBusy}
                                onClick={(e) => { e.stopPropagation(); handleConnectPeer(peer, 'direct_audio'); }}
                                className="text-sm px-4 py-2 flex items-center justify-center gap-1 bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 hover:bg-amber-200 dark:hover:bg-amber-900/50"
                              >
                                  <PhoneCall size={14} />
                                  مكالمة
                              </Button>
                          </div>
                      </div>
                  ))
              )}
          </div>
      </div>

      {/* Password Prompt Modal */}
      <AnimatePresence>
          {pendingPeer && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[400] bg-slate-900/95 flex items-center justify-center p-6"
              >
                  <motion.div 
                    initial={{ scale: 0.9, y: 20 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.9, y: 20 }}
                    className="bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-2xl max-w-sm w-full space-y-6"
                  >
                      <div className="text-center space-y-2">
                          <h2 className="text-xl font-bold text-slate-800 dark:text-white">أدخل كلمة المرور</h2>
                          <p className="text-sm text-slate-500">لطلب جلسة مع <span className="font-bold text-amber-500">{pendingPeer.name}</span></p>
                      </div>
                      
                      <input 
                          type="password"
                          value={inputPassword}
                          onChange={(e) => setInputPassword(e.target.value)}
                          placeholder="كلمة المرور"
                          className="w-full px-4 py-3 rounded-xl border-2 border-amber-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-center text-lg font-bold focus:outline-none focus:border-amber-500"
                          autoFocus
                      />

                      <div className="flex gap-3">
                          <Button 
                              variant="primary" 
                              fullWidth 
                              onClick={submitPassword}
                              disabled={!inputPassword}
                          >
                              طلب جلسة
                          </Button>
                          <Button 
                              variant="secondary" 
                              fullWidth 
                              onClick={() => setPendingPeer(null)}
                          >
                              إلغاء
                          </Button>
                      </div>
                  </motion.div>
              </motion.div>
          )}
      </AnimatePresence>

      {/* Connection Error Modal */}
      <AnimatePresence>
          {connectionError && (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[500] bg-slate-900/95 flex items-center justify-center p-6"
              >
                  <motion.div 
                    initial={{ scale: 0.9, y: 20 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0.9, y: 20 }}
                    className="bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-2xl max-w-sm w-full text-center space-y-6"
                  >
                      <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto">
                          <X size={32} className="text-red-500" />
                      </div>
                      <h2 className="text-xl font-bold text-slate-800 dark:text-white">{connectionError}</h2>
                      <Button 
                          variant="primary" 
                          fullWidth 
                          onClick={() => setConnectionError(null)}
                          className="bg-red-500 hover:bg-red-600"
                      >
                          حسناً
                      </Button>
                  </motion.div>
              </motion.div>
          )}
      </AnimatePresence>
      </div>
    </div>
  );
});
