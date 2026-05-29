import React, { useState, useEffect } from 'react';
import { adminService } from '../services/adminService';
import { statsService } from '../services/StatsService';
import { UserFeedback, RemoteConfig, FirebaseConfigData } from '../types';
import { ChevronLeft, MessageSquare, Activity, Trash2, CheckCircle, AlertTriangle, Info, Settings, ShieldAlert, Save, Loader2, Lock, User, Mail, Key, LogIn, BarChart3, Users, Clock } from 'lucide-react';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import { useAppContext } from '../contexts/AppContext';
import { motion } from 'framer-motion';
import { auth, db } from '../services/firebaseConfig';
import { signInWithPopup, GoogleAuthProvider, signInWithEmailAndPassword, createUserWithEmailAndPassword, updatePassword, updateEmail, getRedirectResult } from 'firebase/auth';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';

interface AdminViewProps {
  onBack: () => void;
}

const AdminView: React.FC<AdminViewProps> = ({ onBack }) => {
  const { showToast } = useAppContext();
  const [activeTab, setActiveTab] = useState<'feedback' | 'config' | 'security' | 'stats' | 'databases'>('stats');
  const [feedback, setFeedback] = useState<UserFeedback[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [isPromotionMode, setIsPromotionMode] = useState(localStorage.getItem('promotion_mode') === 'true');
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  
  // Database Tab State
  const [remoteConfigs, setRemoteConfigs] = useState<RemoteConfig[]>([]);
  const [activeConfigId, setActiveConfigId] = useState<string | null>(null);
  const [newConfigName, setNewConfigName] = useState('');
  const [newConfigJson, setNewConfigJson] = useState('');
  const [isAddingConfig, setIsAddingConfig] = useState(false);
  const [isTestingConfig, setIsTestingConfig] = useState(false);
  const [isActivatingConfig, setIsActivatingConfig] = useState<string | null>(null);
  
  // Stats State
  const [stats, setStats] = useState<any>(null);
  const [chartData, setChartData] = useState<any[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [isLoadingStats, setIsLoadingStats] = useState(false);
  
  // Auth State
  const [isAuthenticated, setIsAuthenticated] = useState(sessionStorage.getItem('admin_authenticated') === 'true');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  
  // Security Tab State
  const [adminCreds, setAdminCreds] = useState({ email: '', password: '' });
  const [isSavingCreds, setIsSavingCreds] = useState(false);
  const [isGoogleLoggingIn, setIsGoogleLoggingIn] = useState(false);

  const parseConfigJson = (jsonStr: string) => {
    let cleaned = jsonStr.trim();
    // 1. Remove comments
    cleaned = cleaned.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '$1');
    // 2. Remove variable declarations
    cleaned = cleaned.replace(/^(const|var|let|export)\s+\w+\s*=\s*/, '');
    // 3. Remove trailing semicolon
    cleaned = cleaned.replace(/;$/, '');
    // 4. Extract only the object part
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) cleaned = match[0];

    const fixNonStrict = (str: string) => {
      return str
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)(\s*:)/g, '$1"$2"$3')
        .replace(/'/g, '"')
        .replace(/,\s*([\}\]])/g, '$1');
    };

    try {
      return JSON.parse(cleaned);
    } catch (e) {
      return JSON.parse(fixNonStrict(cleaned));
    }
  };

  const handleTestConnection = async () => {
    if (!newConfigJson) {
      showToast('يرجى إدخال كود الإعدادات أولاً', 'error');
      return;
    }
    setIsTestingConfig(true);
    try {
      const config = parseConfigJson(newConfigJson);
      const success = await adminService.testConnection(config);
      if (success) {
        showToast('تم الاتصال بنجاح! الإعدادات صحيحة.', 'success');
      } else {
        showToast('فشل الاتصال. تأكد من صحة البيانات وصلاحيات الوصول.', 'error');
      }
    } catch (e: any) {
      showToast('خطأ في تنسيق الكود: ' + (e.message || ''), 'error');
    } finally {
      setIsTestingConfig(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsGoogleLoggingIn(true);
    try {
      const provider = new GoogleAuthProvider();
      // Use popup instead of redirect for better compatibility in iframes/mobile
      const result = await signInWithPopup(auth, provider);
      if (result.user) {
        if (result.user.email?.toLowerCase() === 'mushiralmahsani0@gmail.com') {
          setIsAuthenticated(true);
          sessionStorage.setItem('admin_authenticated', 'true');
          showToast('تم تسجيل الدخول بجوجل بنجاح', 'success');
        } else {
          showToast('هذا الحساب ليس لديه صلاحيات مطور', 'error');
        }
      }
    } catch (err: any) {
      console.error("Google login error:", err);
      if (err.code === 'auth/popup-blocked') {
        showToast('يرجى السماح بالنوافذ المنبثقة للمتابعة', 'error');
      } else {
        showToast('فشل تسجيل الدخول بجوجل: ' + (err.message || ''), 'error');
      }
    } finally {
      setIsGoogleLoggingIn(false);
    }
  };

  useEffect(() => {
    // Handle redirect result
    getRedirectResult(auth).then((result) => {
      if (result?.user) {
        if (result.user.email?.toLowerCase() === 'mushiralmahsani0@gmail.com') {
          setIsAuthenticated(true);
          sessionStorage.setItem('admin_authenticated', 'true');
          showToast('تم تسجيل الدخول بجوجل بنجاح', 'success');
        } else {
          showToast('هذا الحساب ليس لديه صلاحيات مطور', 'error');
        }
      }
    }).catch((error) => {
      console.error("Redirect result error:", error);
    });
  }, []);

  const togglePromotionMode = () => {
    const next = !isPromotionMode;
    setIsPromotionMode(next);
    localStorage.setItem('promotion_mode', String(next));
    window.dispatchEvent(new CustomEvent('promotion-mode-changed', { detail: next }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    const email = loginEmail.trim().toLowerCase();
    const password = loginPassword;

    try {
      // 1. Try standard Firebase Auth first
      if (password.length >= 6) {
        try {
          await signInWithEmailAndPassword(auth, email, password);
          setIsAuthenticated(true);
          sessionStorage.setItem('admin_authenticated', 'true');
          showToast('تم تسجيل الدخول بنجاح', 'success');
          setIsLoggingIn(false);
          return;
        } catch (authErr: any) {
          console.warn("Firebase Auth login failed, trying fallback...", authErr.code);
        }
      }

      // 2. Hardcoded fallback for the specific user reported issue
      if (email === 'mushiralmahsani0@gmail.com' && password === 'admin') {
          setIsAuthenticated(true);
          sessionStorage.setItem('admin_authenticated', 'true');
          showToast('تم تسجيل الدخول (وضع المسؤول المحلي). ملاحظة: لن تتمكن من حفظ التعديلات في السحابة بدون تسجيل الدخول بجوجل.', 'info');
          setIsLoggingIn(false);
          return;
      }

      // 3. Check stored credentials (allows short passwords like 'admin')
      const storedCreds = await adminService.getAdminCredentials();
      
      if (email === storedCreds.email.toLowerCase() && password === storedCreds.password) {
          setIsAuthenticated(true);
          sessionStorage.setItem('admin_authenticated', 'true');
          showToast('تم تسجيل الدخول (بيانات محلية)', 'success');
          return;
      }

      throw new Error("البريد أو كلمة المرور غير صحيحة");
    } catch (err: any) {
      console.error("Login error:", err);
      if (err.message === "AUTH_MISMATCH") {
          showToast('كلمة المرور غير متوافقة مع الحساب المسجل', 'error');
      } else if (err.code === 'auth/wrong-password' || err.code === 'auth/user-not-found') {
          showToast('البريد أو كلمة المرور غير صحيحة', 'error');
      } else {
          showToast('فشل تسجيل الدخول: ' + (err.message || 'خطأ غير معروف'), 'error');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSaveCreds = async () => {
    if (!adminCreds.email || !adminCreds.password) {
      showToast('يرجى ملء جميع الحقول', 'error');
      return;
    }
    setIsSavingCreds(true);
    try {
      const user = auth.currentUser;
      if (user) {
          // Update Firebase Auth credentials if possible
          if (adminCreds.email !== user.email) {
              await updateEmail(user, adminCreds.email);
          }
          if (adminCreds.password) {
              await updatePassword(user, adminCreds.password);
          }
      }
      
      await adminService.updateAdminCredentials(adminCreds);
      showToast('تم تحديث بيانات الدخول بنجاح', 'success');
    } catch (err: any) {
      console.error("Update creds error:", err);
      if (err.code === 'auth/requires-recent-login') {
          showToast('يرجى تسجيل الخروج والدخول مرة أخرى لتغيير البيانات الحساسة', 'error');
      } else {
          showToast('فشل تحديث البيانات', 'error');
      }
    } finally {
      setIsSavingCreds(false);
    }
  };

  useEffect(() => {
    // Auto-login if Auth matches admin email (Google or Email)
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (user) {
        const storedCreds = await adminService.getAdminCredentials();
        if (user.email?.toLowerCase() === storedCreds.email.toLowerCase() || 
            user.email?.toLowerCase() === 'mushiralmahsani0@gmail.com') {
          setIsAuthenticated(true);
          sessionStorage.setItem('admin_authenticated', 'true');
        }
      }
    });
    return () => unsubscribe();
  }, []);

  const loadStats = () => {
    setIsLoadingStats(true);
    Promise.all([
      statsService.getTotalUsers(),
      statsService.getSessionStats(),
      statsService.getChartData()
    ]).then(([users, sessionStats, chart]) => {
      setTotalUsers(users);
      setStats(sessionStats);
      setChartData(chart);
    }).finally(() => setIsLoadingStats(false));
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    if (activeTab === 'feedback') {
      return adminService.onFeedbackReceived(setFeedback);
    } else if (activeTab === 'config') {
      return adminService.onConfigChanged(setConfig);
    } else if (activeTab === 'security') {
      adminService.getAdminCredentials().then(creds => setAdminCreds(creds as any));
    } else if (activeTab === 'stats') {
      loadStats();
    } else if (activeTab === 'databases') {
      const unsubConfigs = adminService.onRemoteConfigsChanged(setRemoteConfigs);
      const unsubActive = adminService.onActiveConfigChanged(setActiveConfigId);
      return () => {
        unsubConfigs();
        unsubActive();
      };
    }
  }, [activeTab, isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="flex flex-col h-full bg-slate-50 dark:bg-brand-surface items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-[2.5rem] p-8 shadow-2xl border border-slate-100 dark:border-slate-700"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="w-20 h-20 bg-emerald-500/10 rounded-3xl flex items-center justify-center text-emerald-500 mb-4">
              <Lock size={40} />
            </div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white">دخول المطور</h2>
            <p className="text-xs font-bold text-slate-400 mt-2">يرجى إدخال بيانات الاعتماد للمتابعة</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-2">البريد الإلكتروني</label>
              <div className="relative">
                <Mail className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-black/20 border-2 border-slate-100 dark:border-slate-800 rounded-2xl py-4 pr-12 pl-4 text-sm font-bold text-slate-700 dark:text-white focus:outline-none focus:border-emerald-500 transition-all"
                  placeholder="admin@example.com"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-2">كلمة المرور</label>
              <div className="relative">
                <Key className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-black/20 border-2 border-slate-100 dark:border-slate-800 rounded-2xl py-4 pr-12 pl-4 text-sm font-bold text-slate-700 dark:text-white focus:outline-none focus:border-emerald-500 transition-all"
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <button 
              type="submit"
              disabled={isLoggingIn}
              className="w-full py-4 bg-emerald-500 text-white rounded-2xl font-black shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 mt-6 hover:bg-emerald-600 transition-all"
            >
              {isLoggingIn ? <Loader2 className="animate-spin" /> : <ShieldAlert size={18} />}
              <span>تسجيل الدخول</span>
            </button>
          </form>

          <div className="relative my-8">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-100 dark:border-slate-700"></div>
            </div>
            <div className="relative flex justify-center text-[10px] uppercase font-black">
              <span className="bg-white dark:bg-slate-800 px-4 text-slate-400">أو للمطورين المعتمدين</span>
            </div>
          </div>

          <button 
            onClick={handleGoogleLogin}
            disabled={isGoogleLoggingIn}
            className="w-full py-4 bg-white dark:bg-slate-700 border-2 border-slate-100 dark:border-slate-600 text-slate-700 dark:text-white rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-slate-50 transition-all"
          >
            {isGoogleLoggingIn ? <Loader2 className="animate-spin" /> : (
              <img src="https://www.gstatic.com/firebase/explore/google.svg" className="w-5 h-5" alt="Google" />
            )}
            <span>الدخول عبر جوجل</span>
          </button>

          <button 
            onClick={onBack}
            className="w-full mt-4 py-3 text-slate-400 font-bold text-sm hover:text-slate-600 transition-colors"
          >
            العودة للرئيسية
          </button>
        </motion.div>
      </div>
    );
  }

  const getLogIcon = (level: string) => {
    switch (level) {
      case 'error': return <AlertTriangle className="text-rose-500" size={18} />;
      case 'warn': return <AlertTriangle className="text-amber-500" size={18} />;
      default: return <Info className="text-blue-500" size={18} />;
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-brand-surface animate-fade-in" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      {/* Header */}
      <div className="p-6 bg-white dark:bg-brand-surface border-b border-slate-200 dark:border-slate-800 flex items-center gap-4">
        <button onClick={onBack} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors">
          <ChevronLeft size={24} className="text-slate-600 dark:text-slate-400" />
        </button>
        <div>
          <h2 className="text-xl font-black text-slate-800 dark:text-white">لوحة تحكم المطور</h2>
          <p className="text-xs font-bold text-slate-400">إدارة الجودة ومراسلات المستخدمين</p>
        </div>
        <button 
          onClick={togglePromotionMode}
          className={`mr-auto px-4 py-2 rounded-xl font-black text-xs transition-all ${isPromotionMode ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}
        >
          وضع التصوير: {isPromotionMode ? 'مفعل' : 'معطل'}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex p-4 gap-2 overflow-x-auto no-scrollbar">
        <button 
          onClick={() => setActiveTab('stats')}
          className={`flex-1 min-w-[100px] flex items-center justify-center gap-2 py-3 rounded-2xl font-black transition-all ${activeTab === 'stats' ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20' : 'bg-white dark:bg-slate-800 text-slate-500'}`}
        >
          <BarChart3 size={18} />
          <span>الإحصائيات</span>
        </button>
        <button 
          onClick={() => setActiveTab('feedback')}
          className={`flex-1 min-w-[100px] flex items-center justify-center gap-2 py-3 rounded-2xl font-black transition-all ${activeTab === 'feedback' ? 'bg-amber-500 text-white shadow-lg shadow-amber-500/20' : 'bg-white dark:bg-slate-800 text-slate-500'}`}
        >
          <MessageSquare size={18} />
          <span>الرسائل ({feedback.filter(f => f.status === 'new').length})</span>
        </button>
        <button 
          onClick={() => setActiveTab('config')}
          className={`flex-1 min-w-[100px] flex items-center justify-center gap-2 py-3 rounded-2xl font-black transition-all ${activeTab === 'config' ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/20' : 'bg-white dark:bg-slate-800 text-slate-500'}`}
        >
          <Settings size={18} />
          <span>الإعدادات</span>
        </button>
        <button 
          onClick={() => setActiveTab('databases')}
          className={`flex-1 min-w-[100px] flex items-center justify-center gap-2 py-3 rounded-2xl font-black transition-all ${activeTab === 'databases' ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/20' : 'bg-white dark:bg-slate-800 text-slate-500'}`}
        >
          <Activity size={18} />
          <span>الخوادم</span>
        </button>
        <button 
          onClick={() => setActiveTab('security')}
          className={`flex-1 min-w-[100px] flex items-center justify-center gap-2 py-3 rounded-2xl font-black transition-all ${activeTab === 'security' ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/20' : 'bg-white dark:bg-slate-800 text-slate-500'}`}
        >
          <Lock size={18} />
          <span>الأمان</span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
        {activeTab === 'stats' ? (
          /* Statistics Tab */
          <div className="space-y-6">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-black text-slate-400">نظرة عامة</h3>
              <div className="flex gap-2">
                <button 
                  onClick={async () => {
                    if (window.confirm('هل أنت متأكد من مسح جميع الإحصائيات؟')) {
                      try {
                        await adminService.clearStats();
                        showToast('تم مسح الإحصائيات بنجاح', 'success');
                        loadStats();
                      } catch (e) {
                        showToast('فشل مسح الإحصائيات', 'error');
                      }
                    }
                  }}
                  className="flex items-center gap-2 px-3 py-1.5 bg-rose-500/10 text-rose-500 rounded-lg text-xs font-bold hover:bg-rose-500 hover:text-white transition-all"
                >
                  <Trash2 size={14} />
                  مسح الإحصائيات
                </button>
                <button 
                  onClick={loadStats}
                  disabled={isLoadingStats}
                  className="flex items-center gap-2 px-3 py-1.5 bg-indigo-500/10 text-indigo-500 rounded-lg text-xs font-bold hover:bg-indigo-500 hover:text-white transition-all disabled:opacity-50"
                >
                  <Activity size={14} className={isLoadingStats ? "animate-spin" : ""} />
                  تحديث الإحصائيات
                </button>
              </div>
            </div>

            {/* Top Cards */}
            <div className="grid grid-cols-3 gap-4">
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="p-4 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col items-center text-center"
              >
                <div className="w-8 h-8 bg-indigo-500/10 rounded-xl flex items-center justify-center text-indigo-500 mb-2">
                  <Users size={16} />
                </div>
                <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">المستخدمين</h4>
                <p className="text-xl font-black text-slate-800 dark:text-white">{totalUsers}</p>
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.1 }}
                className="p-4 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col items-center text-center"
              >
                <div className="w-8 h-8 bg-emerald-500/10 rounded-xl flex items-center justify-center text-emerald-500 mb-2">
                  <Clock size={16} />
                </div>
                <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">جلسات نشطة</h4>
                <p className="text-xl font-black text-slate-800 dark:text-white">{stats?.current || 0}</p>
              </motion.div>

              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2 }}
                className="p-4 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col items-center text-center"
              >
                <div className="w-8 h-8 bg-amber-500/10 rounded-xl flex items-center justify-center text-amber-500 mb-2">
                  <Activity size={16} />
                </div>
                <h4 className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">أجهزة متصلة</h4>
                <p className="text-xl font-black text-slate-800 dark:text-white">{stats?.activePagers || 0}</p>
              </motion.div>
            </div>

            {/* Session Stats Grid */}
            <div className="grid grid-cols-2 gap-4">
              {[
                { label: 'اليوم', value: stats?.daily || 0, color: 'blue' },
                { label: 'الأسبوع', value: stats?.weekly || 0, color: 'purple' },
                { label: 'الشهر', value: stats?.monthly || 0, color: 'amber' },
                { label: 'السنة', value: stats?.yearly || 0, color: 'rose' }
              ].map((item, idx) => (
                <div key={item.label} className="p-4 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700">
                  <p className="text-[10px] font-black text-slate-400 mb-1">{item.label}</p>
                  <p className={`text-xl font-black text-${item.color}-500`}>{item.value}</p>
                </div>
              ))}
            </div>

            {/* Chart */}
            <div className="p-6 bg-white dark:bg-slate-800 rounded-[2.5rem] border border-slate-100 dark:border-slate-700 shadow-sm">
              <h3 className="text-sm font-black text-slate-800 dark:text-white mb-6">نشاط الجلسات (آخر 7 أيام)</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis 
                      dataKey="date" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                      tickFormatter={(val) => format(new Date(val), 'd MMM', { locale: ar })}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 10, fontWeight: 700, fill: '#94a3b8' }}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        borderRadius: '1rem', 
                        border: 'none', 
                        boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                        fontSize: '12px',
                        fontWeight: 'bold'
                      }}
                    />
                    <Area 
                      type="monotone" 
                      dataKey="count" 
                      stroke="#6366f1" 
                      strokeWidth={3}
                      fillOpacity={1} 
                      fill="url(#colorCount)" 
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        ) : activeTab === 'feedback' ? (
          /* Feedback Tab */
          feedback.length > 0 ? (
            feedback.map(item => (
              <div key={item.id} className={`p-5 rounded-3xl border transition-all ${item.status === 'new' ? 'bg-amber-50 border-amber-200 dark:bg-amber-500/5 dark:border-amber-500/20' : 'bg-white border-slate-100 dark:bg-slate-800 dark:border-slate-700'}`}>
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h4 className="font-black text-slate-800 dark:text-white">{item.userName}</h4>
                    <p className="text-[10px] font-bold text-slate-400">{format(item.timestamp, 'PPpp', { locale: ar })}</p>
                  </div>
                  {item.status === 'new' && (
                    <button 
                      onClick={() => adminService.markFeedbackAsRead(item.id)}
                      className="p-2 bg-emerald-500 text-white rounded-lg hover:bg-emerald-600 transition-colors"
                    >
                      <CheckCircle size={16} />
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{item.message}</p>
                {item.deviceInfo && (
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700">
                    <p className="text-[9px] font-mono text-slate-400 break-words whitespace-pre-wrap">{item.deviceInfo}</p>
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="flex flex-col items-center justify-center h-64 text-slate-400">
              <MessageSquare size={48} className="opacity-20 mb-4" />
              <p className="font-bold">لا توجد رسائل حالياً</p>
            </div>
          )
        ) : activeTab === 'config' ? (
          /* Remote Config Tab */
          <div className="space-y-6">
            <div className="p-6 bg-white dark:bg-slate-800 rounded-[2.5rem] border border-slate-100 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-purple-500/10 rounded-2xl flex items-center justify-center text-purple-500">
                  <ShieldAlert size={24} />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 dark:text-white">التحكم عن بُعد</h3>
                  <p className="text-xs font-bold text-slate-400">إدارة حالة التطبيق لجميع المستخدمين</p>
                </div>
              </div>

              {config ? (
                <div className="space-y-6">
                  {/* Maintenance Mode */}
                  <div className="flex items-center justify-between p-4 bg-slate-50 dark:bg-black/20 rounded-2xl border border-slate-100 dark:border-slate-800">
                    <div className="flex flex-col">
                      <span className="text-sm font-black text-slate-800 dark:text-white">وضع الصيانة</span>
                      <span className="text-[10px] font-bold text-slate-400">منع المستخدمين من استخدام التطبيق</span>
                    </div>
                    <button 
                      onClick={() => adminService.updateConfig({ maintenanceMode: !config.maintenanceMode })}
                      className={`w-14 h-8 rounded-full transition-all relative ${config.maintenanceMode ? 'bg-rose-500' : 'bg-slate-200 dark:bg-slate-700'}`}
                    >
                      <div className={`absolute top-1 w-6 h-6 rounded-full bg-white transition-all ${config.maintenanceMode ? 'right-7' : 'right-1'}`} />
                    </button>
                  </div>

                  {/* Maintenance Message */}
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest">رسالة الصيانة</label>
                    <textarea 
                      value={config.maintenanceMessage}
                      onChange={(e) => setConfig({ ...config, maintenanceMessage: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-black/20 border-2 border-slate-100 dark:border-slate-800 rounded-2xl p-4 text-xs font-bold text-slate-700 dark:text-white focus:outline-none focus:border-purple-500 transition-all resize-none h-24"
                    />
                  </div>

                  <button 
                    onClick={async () => {
                      setIsSavingConfig(true);
                      await adminService.updateConfig(config);
                      setIsSavingConfig(false);
                    }}
                    disabled={isSavingConfig}
                    className="w-full py-4 bg-purple-600 text-white rounded-2xl font-black shadow-lg shadow-purple-900/20 flex items-center justify-center gap-2"
                  >
                    {isSavingConfig ? <Loader2 className="animate-spin" /> : <Save size={18} />}
                    <span>حفظ الإعدادات العامة</span>
                  </button>
                </div>
              ) : (
                <div className="flex justify-center p-10">
                  <Loader2 className="animate-spin text-purple-500" size={32} />
                </div>
              )}
            </div>

            <div className="p-6 bg-rose-500/5 border border-rose-500/10 rounded-[2.5rem] space-y-3">
              <h4 className="text-xs font-black text-rose-500 uppercase tracking-widest flex items-center gap-2">
                <AlertTriangle size={14} /> منطقة الخطر
              </h4>
              <p className="text-[10px] font-bold text-slate-500 leading-relaxed">
                تعديل هذه الإعدادات سيؤثر على جميع المستخدمين فوراً. يرجى الحذر عند تفعيل وضع الصيانة.
              </p>
            </div>
          </div>
        ) : activeTab === 'databases' ? (
          /* Databases Tab */
          <div className="space-y-6">
            {!auth.currentUser && (
              <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl flex items-start gap-3">
                <AlertTriangle className="text-amber-500 shrink-0 mt-0.5" size={18} />
                <div className="space-y-1">
                  <p className="text-xs font-black text-amber-600 dark:text-amber-400">تنبيه: وضع الوصول المحدود</p>
                  <p className="text-[10px] font-bold text-amber-600/70 dark:text-amber-400/70 leading-relaxed">
                    أنت حالياً في وضع المسؤول المحلي. يمكنك اختبار الاتصالات ولكن لا يمكنك حفظ خوادم جديدة في السحابة. 
                    يرجى تسجيل الدخول باستخدام حساب جوجل المعتمد (mushiralmahsani0@gmail.com) للحصول على كامل الصلاحيات.
                  </p>
                  <button 
                    onClick={handleGoogleLogin}
                    className="mt-2 text-[10px] font-black underline text-amber-700 dark:text-amber-300"
                  >
                    تسجيل الدخول بجوجل الآن
                  </button>
                </div>
              </div>
            )}

            {/* Add New Config */}
            <div className="p-6 bg-white dark:bg-slate-800 rounded-[2.5rem] border border-slate-100 dark:border-slate-700 shadow-sm space-y-4">
              <div className="flex items-center gap-4 mb-2">
                <div className="w-10 h-10 bg-rose-500/10 rounded-xl flex items-center justify-center text-rose-500">
                  <Activity size={20} />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 dark:text-white">إضافة خادم جديد</h3>
                  <p className="text-[10px] font-bold text-slate-400">أضف إعدادات Firebase لقاعدة بيانات جديدة</p>
                </div>
              </div>

              <div className="space-y-3">
                <input 
                  type="text"
                  value={newConfigName}
                  onChange={(e) => setNewConfigName(e.target.value)}
                  placeholder="اسم الخادم (مثلاً: خادم الطوارئ)"
                  className="w-full bg-slate-50 dark:bg-black/20 border-2 border-slate-100 dark:border-slate-800 rounded-2xl py-3 px-4 text-sm font-bold text-slate-700 dark:text-white focus:outline-none focus:border-rose-500 transition-all"
                />
                <textarea 
                  value={newConfigJson}
                  onChange={(e) => setNewConfigJson(e.target.value)}
                  placeholder="لصق كود Firebase Config JSON هنا..."
                  className="w-full bg-slate-50 dark:bg-black/20 border-2 border-slate-100 dark:border-slate-800 rounded-2xl p-4 text-xs font-mono text-slate-700 dark:text-white focus:outline-none focus:border-rose-500 transition-all h-32 resize-none"
                />
                <div className="flex gap-3">
                  <button 
                    onClick={handleTestConnection}
                    disabled={isTestingConfig || isAddingConfig}
                    className="flex-1 py-4 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-2xl font-black flex items-center justify-center gap-2 hover:bg-slate-200 dark:hover:bg-slate-600 transition-all"
                  >
                    {isTestingConfig ? <Loader2 className="animate-spin" /> : <Activity size={18} />}
                    <span>اختبار الاتصال</span>
                  </button>
                  <button 
                    onClick={async () => {
                      if (!newConfigName || !newConfigJson) {
                        showToast('يرجى إكمال البيانات', 'error');
                        return;
                      }
                      setIsAddingConfig(true);
                      try {
                        // Check if actually signed in to Firebase for cloud permissions
                        if (!auth.currentUser) {
                          showToast('تنبيه: أنت لست مسجلاً في Firebase. يرجى تسجيل الدخول بجوجل للحصول على صلاحيات التعديل السحابي.', 'info');
                          setIsAddingConfig(false);
                          return;
                        }

                        const config = parseConfigJson(newConfigJson);

                        // Validate required fields
                        const required = ['projectId', 'appId', 'apiKey', 'authDomain'];
                        const missing = required.filter(key => !config[key]);
                        if (missing.length > 0) {
                          throw new Error(`بيانات ناقصة في الإعدادات: ${missing.join(', ')}`);
                        }

                        await adminService.addRemoteConfig(newConfigName, config);
                        setNewConfigName('');
                        setNewConfigJson('');
                        showToast('تمت إضافة الخادم بنجاح', 'success');
                      } catch (e: any) {
                        console.error("Config Save Error:", e);
                        showToast(e.message || 'فشل حفظ الخادم. تأكد من جودة الاتصال وصلاحيات المطور.', 'error');
                      } finally {
                        setIsAddingConfig(false);
                      }
                    }}
                    disabled={isAddingConfig || isTestingConfig}
                    className="flex-[2] py-4 bg-rose-500 text-white rounded-2xl font-black flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20"
                  >
                    {isAddingConfig ? <Loader2 className="animate-spin" /> : <Save size={18} />}
                    <span>حفظ وإضافة للمكتبة</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Config List */}
            <div className="space-y-4">
              <h3 className="text-sm font-black text-slate-400 px-2">مكتبة الخوادم</h3>
              
              {/* Default Master Option */}
              <div className={`p-5 rounded-3xl border transition-all ${!activeConfigId ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30' : 'bg-white border-slate-100 dark:bg-slate-800 dark:border-slate-700'}`}>
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${!activeConfigId ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-400'}`}>
                      <CheckCircle size={20} />
                    </div>
                    <div>
                      <h4 className="font-black text-slate-800 dark:text-white">الخادم الافتراضي</h4>
                      <p className="text-[10px] font-bold text-slate-400">القاعدة الأساسية المدمجة بالتطبيق</p>
                    </div>
                  </div>
                  {activeConfigId && (
                    <button 
                      onClick={() => adminService.setActiveConfig(null)}
                      className="px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 rounded-xl text-xs font-black hover:bg-emerald-500 hover:text-white transition-all"
                    >
                      تفعيل الافتراضي
                    </button>
                  )}
                </div>
              </div>

              {/* Remote Configs */}
              {remoteConfigs.map(config => (
                <div key={config.id} className={`p-5 rounded-3xl border transition-all ${activeConfigId === config.id ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30' : 'bg-white border-slate-100 dark:bg-slate-800 dark:border-slate-700'}`}>
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${activeConfigId === config.id ? 'bg-emerald-500 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-400'}`}>
                        <Activity size={20} />
                      </div>
                      <div>
                        <h4 className="font-black text-slate-800 dark:text-white">{config.name}</h4>
                        <p className="text-[10px] font-bold text-slate-400">ID: {config.config.projectId}</p>
                      </div>
                    </div>
                    
                    <div className="flex gap-2">
                      <button 
                        onClick={async () => {
                          if (window.confirm('هل أنت متأكد من حذف هذا الخادم؟')) {
                            await adminService.deleteRemoteConfig(config.id);
                            showToast('تم حذف الخادم', 'success');
                          }
                        }}
                        className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 size={18} />
                      </button>
                      
                      {activeConfigId !== config.id && (
                        <button 
                          onClick={async () => {
                            setIsActivatingConfig(config.id);
                            try {
                              await adminService.setActiveConfig(config.id);
                              showToast(`تم تفعيل ${config.name} لجميع المستخدمين`, 'success');
                            } finally {
                              setIsActivatingConfig(null);
                            }
                          }}
                          disabled={isActivatingConfig === config.id}
                          className="px-4 py-2 bg-emerald-500 text-white rounded-xl text-xs font-black shadow-lg shadow-emerald-500/20"
                        >
                          {isActivatingConfig === config.id ? <Loader2 size={14} className="animate-spin" /> : 'تفعيل وتعميم'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* Security Tab */
          <div className="space-y-6">
            <div className="p-6 bg-white dark:bg-slate-800 rounded-[2.5rem] border border-slate-100 dark:border-slate-700 shadow-sm space-y-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-emerald-500/10 rounded-2xl flex items-center justify-center text-emerald-500">
                  <Lock size={24} />
                </div>
                <div>
                  <h3 className="font-black text-slate-800 dark:text-white">بيانات الدخول</h3>
                  <p className="text-xs font-bold text-slate-400">تغيير البريد الإلكتروني وكلمة المرور للوحة التحكم</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-2">البريد الإلكتروني الجديد</label>
                  <div className="relative">
                    <Mail className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input 
                      type="email"
                      value={adminCreds.email}
                      onChange={(e) => setAdminCreds({ ...adminCreds, email: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-black/20 border-2 border-slate-100 dark:border-slate-800 rounded-2xl py-4 pr-12 pl-4 text-sm font-bold text-slate-700 dark:text-white focus:outline-none focus:border-emerald-500 transition-all"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest mr-2">كلمة المرور الجديدة</label>
                  <div className="relative">
                    <Key className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                    <input 
                      type="password"
                      value={adminCreds.password}
                      onChange={(e) => setAdminCreds({ ...adminCreds, password: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-black/20 border-2 border-slate-100 dark:border-slate-800 rounded-2xl py-4 pr-12 pl-4 text-sm font-bold text-slate-700 dark:text-white focus:outline-none focus:border-emerald-500 transition-all"
                      placeholder="اتركها فارغة لعدم التغيير"
                    />
                  </div>
                </div>

                <button 
                  onClick={handleSaveCreds}
                  disabled={isSavingCreds}
                  className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-black shadow-lg shadow-emerald-900/20 flex items-center justify-center gap-2"
                >
                  {isSavingCreds ? <Loader2 className="animate-spin" /> : <Save size={18} />}
                  <span>تحديث بيانات الدخول</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminView;
