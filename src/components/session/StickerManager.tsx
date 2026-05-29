import React, { useState, useEffect } from 'react';
import { Plus, X, Trash2, Smile, Package, Image as ImageIcon, Search, Save, ChevronLeft, ChevronRight, Shuffle, Wand2, RefreshCw } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { Sticker, StickerCollection } from '../../types';
import { settingsService } from '../../services/SettingsService';
import { motion, AnimatePresence } from 'motion/react';
import { RenderTextSticker } from './RenderTextSticker';

interface StickerManagerProps {
    isOpen: boolean;
    onClose: () => void;
}

const COMMON_ICONS = [
    'Heart', 'Star', 'ThumbsUp', 'Zap', 'Flame', 'Ghost', 'Rocket', 'Crown', 
    'Music', 'Volume2', 'Mic', 'Camera', 'Video', 'MessageCircle', 'Send',
    'Bell', 'Gift', 'Coffee', 'Pizza', 'Beer', 'Sun', 'Moon', 'Cloud',
    'Award', 'Badge', 'Bomb', 'Brain', 'Camera', 'Candy', 'Car', 'Cat',
    'Check', 'Circle', 'Clock', 'Cloud', 'Code', 'Coins', 'Compass', 'Controller',
    'Diamond', 'Dice', 'Dog', 'Eye', 'FastForward', 'Fingerprint', 'Flag', 'Flower',
    'Gamepad', 'Gem', 'Globe', 'Hammer', 'IceCream', 'Key', 'Layers', 'Leaf'
];

interface StickerPreset {
    name: string;
    textColor: string;
    bgColor: string;
    bgGradient: boolean;
    bgGradientTo: string;
    borderColor: string;
    borderWidth: number;
    fontFamily: string;
    badgeStyle: 'banner' | 'pill' | 'ticket' | 'cloud' | 'shield' | 'bubble' | 'standard';
    glow: boolean;
    skew: 'none' | 'left' | 'right';
    iconName?: string;
    strokeText: boolean;
}

const STICKER_PRESETS: StickerPreset[] = [
    {
        name: 'زمردي وهاج 🔥',
        textColor: '#ffffff',
        bgColor: '#047857',
        bgGradient: true,
        bgGradientTo: '#10b981',
        borderColor: '#ffffff',
        borderWidth: 2,
        fontFamily: 'Cairo',
        badgeStyle: 'standard',
        glow: true,
        skew: 'right',
        iconName: 'Flame',
        strokeText: true,
    },
    {
        name: 'ذهبي الغروب 🌅',
        textColor: '#ffffff',
        bgColor: '#f59e0b',
        bgGradient: true,
        bgGradientTo: '#ef4444',
        borderColor: '#fef3c7',
        borderWidth: 3,
        fontFamily: 'Lalezar',
        badgeStyle: 'ticket',
        glow: true,
        skew: 'none',
        iconName: 'Award',
        strokeText: true,
    },
    {
        name: 'قرمزي ملكي 👑',
        textColor: '#ffffff',
        bgColor: '#db2777',
        bgGradient: true,
        bgGradientTo: '#7c3aed',
        borderColor: '#fce7f3',
        borderWidth: 2,
        fontFamily: 'Tajawal',
        badgeStyle: 'shield',
        glow: true,
        skew: 'none',
        iconName: 'Crown',
        strokeText: true,
    },
    {
        name: 'أزرق سايبر ⚡',
        textColor: '#ffffff',
        bgColor: '#06b6d4',
        bgGradient: true,
        bgGradientTo: '#2563eb',
        borderColor: '#ffffff',
        borderWidth: 2,
        fontFamily: 'Almarai',
        badgeStyle: 'pill',
        glow: true,
        skew: 'left',
        iconName: 'Zap',
        strokeText: false,
    },
    {
        name: 'درع أسود فخم 🖤',
        textColor: '#f8fafc',
        bgColor: '#0f172a',
        bgGradient: true,
        bgGradientTo: '#334155',
        borderColor: '#10b981',
        borderWidth: 3,
        fontFamily: 'Reem Kufi',
        badgeStyle: 'shield',
        glow: true,
        skew: 'none',
        iconName: 'Shield',
        strokeText: true,
    },
    {
        name: 'سحابة فرحة ☁️',
        textColor: '#1e3a8a',
        bgColor: '#38bdf8',
        bgGradient: true,
        bgGradientTo: '#bee3f8',
        borderColor: '#1d4ed8',
        borderWidth: 2,
        fontFamily: 'Cairo',
        badgeStyle: 'cloud',
        glow: false,
        skew: 'none',
        iconName: 'Heart',
        strokeText: false,
    }
];

export const StickerManager: React.FC<StickerManagerProps> = ({ isOpen, onClose }) => {
    const [collections, setCollections] = useState<StickerCollection[]>([]);
    const [activeCollectionId, setActiveCollectionId] = useState<string | null>(null);
    const [isCreatingCollection, setIsCreatingCollection] = useState(false);
    const [newCollectionName, setNewCollectionName] = useState('');
    
    const [isAddingSticker, setIsAddingSticker] = useState(false);
    const [stickerType, setStickerType] = useState<'emoji' | 'icon' | 'image' | 'text'>('emoji');
    const [stickerValue, setStickerValue] = useState('');
    const [iconSearch, setIconSearch] = useState('');
    const [showSidebar, setShowSidebar] = useState(true);
    const [activeTab, setActiveTab] = useState<'stickers' | 'add'>('stickers');
    const [isUploading, setIsUploading] = useState(false);

    // Advanced Sticker Studio States
    const [advText1, setAdvText1] = useState('جامد!');
    const [advText2, setAdvText2] = useState('ملصق متميز');
    const [advFontFamily, setAdvFontFamily] = useState('Cairo');
    const [advTextColor, setAdvTextColor] = useState('#ffffff');
    const [advBgColor, setAdvBgColor] = useState('#059669');
    const [advBgGradient, setAdvBgGradient] = useState(true);
    const [advBgGradientTo, setAdvBgGradientTo] = useState('#10b981');
    const [advBorderWidth, setAdvBorderWidth] = useState(2);
    const [advBorderStyle, setAdvBorderStyle] = useState<'solid' | 'dashed' | 'dotted' | 'double'>('solid');
    const [advBorderColor, setAdvBorderColor] = useState('#ffffff');
    const [advBorderRadius, setAdvBorderRadius] = useState('xl');
    const [advIconName, setAdvIconName] = useState('Flame');
    const [advIconPosition, setAdvIconPosition] = useState<'before' | 'after' | 'top' | 'bottom'>('before');
    const [advIconColor, setAdvIconColor] = useState('#ffffff');
    const [advBadgeStyle, setAdvBadgeStyle] = useState<'banner' | 'pill' | 'ticket' | 'cloud' | 'shield' | 'bubble' | 'standard'>('standard');
    const [advGlow, setAdvGlow] = useState(true);
    const [advSkew, setAdvSkew] = useState<'none' | 'left' | 'right'>('right');
    const [advFontSize1, setAdvFontSize1] = useState(14);
    const [advFontSize2, setAdvFontSize2] = useState(10);
    const [advStrokeText, setAdvStrokeText] = useState(true);

    const applyPreset = (preset: StickerPreset) => {
        setAdvTextColor(preset.textColor);
        setAdvBgColor(preset.bgColor);
        setAdvBgGradient(preset.bgGradient);
        setAdvBgGradientTo(preset.bgGradientTo);
        setAdvBorderColor(preset.borderColor);
        setAdvBorderWidth(preset.borderWidth);
        setAdvFontFamily(preset.fontFamily);
        setAdvBadgeStyle(preset.badgeStyle);
        setAdvGlow(preset.glow);
        setAdvSkew(preset.skew);
        if (preset.iconName) setAdvIconName(preset.iconName);
        setAdvStrokeText(preset.strokeText);
    };

    useEffect(() => {
        // Auto-hide sidebar on mobile
        if (window.innerWidth < 768) {
            setShowSidebar(false);
        }
    }, []);
    useEffect(() => {
        const saved = settingsService.get('stickerCollections') || [];
        
        // Add starter collection if empty
        if (saved.length === 0) {
            const starter: StickerCollection = {
                id: 'starter-1',
                name: 'مجموعة البداية 🚀',
                isCustom: true,
                stickers: [
                    { id: 's1', type: 'emoji', content: '🔥' },
                    { id: 's2', type: 'emoji', content: '❤️' },
                    { id: 's3', type: 'emoji', content: '😂' },
                    { id: 's4', type: 'emoji', content: '🤔' },
                    { id: 's15', type: 'emoji', content: '😱' },
                    { id: 's16', type: 'emoji', content: '🎉' },
                    { id: 's11', type: 'emoji', content: '🚀' },
                    { id: 's12', type: 'emoji', content: '✨' },
                    { id: 's5', type: 'icon', content: 'Heart' },
                    { id: 's6', type: 'icon', content: 'Star' },
                    { id: 's7', type: 'icon', content: 'Zap' },
                    { id: 's13', type: 'icon', content: 'Flame' },
                    { id: 's17', type: 'icon', content: 'Rocket' },
                    { id: 's18', type: 'icon', content: 'Ghost' },
                    { id: 's19', type: 'icon', content: 'Beer' },
                    { id: 's20', type: 'icon', content: 'Gamepad2' },
                    { id: 's8', type: 'text', content: 'جامد!' },
                    { id: 's9', type: 'text', content: 'تحذير' },
                    { id: 's10', type: 'text', content: 'بث مباشر' },
                    { id: 's14', type: 'text', content: 'أخبار عاجلة' }
                ]
            };
            setCollections([starter]);
            setActiveCollectionId(starter.id);
            saveCollections([starter]);
        } else {
            setCollections(saved);
            if (!activeCollectionId) {
                setActiveCollectionId(saved[0].id);
            }
        }
    }, [isOpen]);

    const saveCollections = async (updated: StickerCollection[]) => {
        setCollections(updated);
        await settingsService.set('stickerCollections', updated);
    };

    const handleAddCollection = () => {
        if (!newCollectionName.trim()) return;
        const newCol: StickerCollection = {
            id: Date.now().toString(),
            name: newCollectionName,
            stickers: [],
            isCustom: true
        };
        const updated = [...collections, newCol];
        saveCollections(updated);
        setActiveCollectionId(newCol.id);
        setNewCollectionName('');
        setIsCreatingCollection(false);
    };

    const handleDeleteCollection = (id: string) => {
        const updated = collections.filter(c => c.id !== id);
        saveCollections(updated);
        if (activeCollectionId === id) {
            setActiveCollectionId(updated.length > 0 ? updated[0].id : null);
        }
    };

    const handleAddSticker = (valueOverride?: string, typeOverride?: 'emoji' | 'icon' | 'image' | 'text') => {
        const val = valueOverride || stickerValue;
        const type = typeOverride || stickerType;
        
        if (!val && type !== 'image') return;
        if (!activeCollectionId) return;

        const updated = collections.map(col => {
            if (col.id === activeCollectionId) {
                const newSticker: Sticker = {
                    id: Date.now().toString(),
                    content: val,
                    type: type
                };
                return { ...col, stickers: [...col.stickers, newSticker] };
            }
            return col;
        });

        saveCollections(updated);
        setStickerValue('');
        setIconSearch('');
        setIsAddingSticker(false);
    };

    const handleSaveAdvancedSticker = () => {
        const configData = {
            isAdvanced: true,
            text1: advText1,
            text2: advText2,
            fontFamily: advFontFamily,
            textColor: advTextColor,
            bgColor: advBgColor,
            bgGradient: advBgGradient,
            bgGradientTo: advBgGradientTo,
            borderWidth: advBorderWidth,
            borderStyle: advBorderStyle,
            borderColor: advBorderColor,
            borderRadius: advBorderRadius,
            iconName: advIconName,
            iconPosition: advIconPosition,
            iconColor: advIconColor,
            badgeStyle: advBadgeStyle,
            glow: advGlow,
            skew: advSkew,
            fontSize1: advFontSize1,
            fontSize2: advFontSize2,
            strokeText: advStrokeText
        };
        const generatedJSON = JSON.stringify(configData);
        handleAddSticker(generatedJSON, 'text');
    };

    const handleDeleteSticker = (stickerId: string) => {
        const updated = collections.map(col => {
            if (col.id === activeCollectionId) {
                return { ...col, stickers: col.stickers.filter(s => s.id !== stickerId) };
            }
            return col;
        });
        saveCollections(updated);
    };

    const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 800 * 1024) { // Increased to 800KB
            alert('حجم الصورة كبير جداً. يرجى اختيار صورة أقل من 800 كيلوبايت لضمان سرعة التحميل.');
            return;
        }

        setIsUploading(true);
        const reader = new FileReader();
        reader.onloadend = () => {
            const base64 = reader.result as string;
            // Use 'image' explicitly here to avoid state race
            setStickerType('image');
            handleAddSticker(base64, 'image');
            setIsUploading(false);
        };
        reader.onerror = () => {
            alert('فشل تحميل الصورة. حاول مجدداً.');
            setIsUploading(false);
        };
        reader.readAsDataURL(file);
    };

    if (!isOpen) return null;

    const activeCollection = collections.find(c => c.id === activeCollectionId);

    // Filter icons based on search
    const filteredIcons = iconSearch.length > 0 
        ? Object.keys(LucideIcons).filter(k => {
            const lowerK = k.toLowerCase();
            const lowerSearch = iconSearch.toLowerCase();
            return (lowerK.includes(lowerSearch) || lowerK.includes(lowerSearch.replace(/ /g, ''))) && 
                   typeof (LucideIcons as any)[k] !== 'undefined' &&
                   k !== 'default' &&
                   /^[A-Z]/.test(k); // Icons start with Uppercase
          }).slice(0, 60)
        : COMMON_ICONS;

    return (
        <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
            onClick={onClose}
        >
            <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-[32px] overflow-hidden flex flex-col h-[600px] max-h-[90vh] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.5)] border border-white/10"
                onClick={(e: React.MouseEvent) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="p-4 md:p-5 border-b border-black/5 dark:border-white/10 flex items-center justify-between bg-gradient-to-r from-emerald-500 to-teal-600 text-brand-dark">
                    <div className="flex items-center gap-2">
                        <button 
                            onClick={() => setShowSidebar(!showSidebar)}
                            className="md:hidden p-2 hover:bg-black/10 rounded-xl"
                        >
                            <ChevronRight className={`transition-transform ${showSidebar ? 'rotate-180' : ''}`} />
                        </button>
                        <h2 className="font-black flex items-center gap-2 md:gap-3 text-base md:text-lg">
                            <div className="p-1.5 md:p-2 bg-brand-dark/10 rounded-lg md:rounded-xl">
                                <Package size={20} className="md:w-6 md:h-6" />
                            </div>
                            <span className="hidden xs:inline">إدارة الملصقات المخصصة</span>
                            <span className="xs:hidden">الملصقات</span>
                        </h2>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-black/10 rounded-full transition-colors">
                        <X size={24} className="md:w-7 md:h-7" />
                    </button>
                </div>

                <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
                    {/* Sidebar: Collections */}
                    <AnimatePresence>
                        {showSidebar && (
                            <motion.div 
                                initial={{ width: 0, opacity: 0 }}
                                animate={{ width: window.innerWidth < 768 ? '100%' : 240, opacity: 1 }}
                                exit={{ width: 0, opacity: 0 }}
                                className={`border-l border-black/5 dark:border-white/10 flex flex-col bg-black/[0.02] dark:bg-white/[0.02] absolute md:relative inset-0 z-30 md:z-auto md:w-[240px] h-full overflow-hidden`}
                            >
                                <div className="p-3 flex items-center gap-2">
                                    <button 
                                        onClick={() => setIsCreatingCollection(true)}
                                        className="flex-1 flex items-center justify-center gap-2 py-3 bg-emerald-500 text-brand-dark rounded-2xl text-xs font-black shadow-lg shadow-emerald-500/20 hover:scale-[1.02] active:scale-95 transition-all"
                                    >
                                        <Plus size={16} /> إضافة مجموعة
                                    </button>
                                    <button 
                                        onClick={() => setShowSidebar(false)}
                                        className="md:hidden p-3 bg-white dark:bg-slate-800 rounded-2xl text-slate-400"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>
                        <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-2">
                            {collections.length === 0 && !isCreatingCollection && (
                                <div className="flex flex-col items-center justify-center py-10 opacity-30 gap-2">
                                    <Package size={32} />
                                    <p className="text-[10px] text-center font-bold">لا توجد مجموعات</p>
                                </div>
                            )}
                            {collections.map(col => (
                                <div 
                                    key={col.id}
                                    onClick={() => setActiveCollectionId(col.id)}
                                    className={`group relative flex items-center transition-all px-4 py-3 rounded-2xl cursor-pointer ${activeCollectionId === col.id ? 'bg-emerald-500 text-brand-dark shadow-lg shadow-emerald-500/20' : 'hover:bg-black/5 dark:hover:bg-white/5 text-slate-500 dark:text-slate-400'}`}
                                >
                                    <span className="text-xs font-black truncate flex-1">{col.name}</span>
                                    {activeCollectionId === col.id && (
                                        <button 
                                            onClick={(e: React.MouseEvent) => { e.stopPropagation(); handleDeleteCollection(col.id); }}
                                            className="opacity-0 group-hover:opacity-100 p-1 text-brand-dark/60 hover:text-brand-dark hover:bg-black/10 rounded-lg transition-all"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    )}
                                </div>
                            ))}
                            {isCreatingCollection && (
                                <motion.div 
                                    initial={{ opacity: 0, x: 10 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    className="p-3 bg-white dark:bg-slate-800 rounded-2xl border-2 border-emerald-500 shadow-xl"
                                >
                                    <input 
                                        autoFocus
                                        value={newCollectionName}
                                        onChange={e => setNewCollectionName(e.target.value)}
                                        placeholder="اسم المجموعة..."
                                        className="w-full bg-transparent text-xs font-black outline-none mb-3 text-right text-slate-900 dark:text-white"
                                        dir="rtl"
                                        onKeyDown={e => e.key === 'Enter' && handleAddCollection()}
                                    />
                                    <div className="flex gap-2">
                                        <button onClick={handleAddCollection} className="flex-1 py-2 bg-emerald-500 text-brand-dark rounded-xl text-[10px] font-black shadow-md">حفظ</button>
                                        <button onClick={() => setIsCreatingCollection(false)} className="px-3 py-2 bg-slate-100 dark:bg-slate-700 rounded-xl text-slate-400"><X size={14}/></button>
                                    </div>
                                </motion.div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Main View: Stickers in Active Collection */}
                    <div className="flex-1 flex flex-col relative bg-slate-50/50 dark:bg-slate-950/20">
                        {activeCollection ? (
                            <>
                                <div className="p-4 border-b border-black/5 dark:border-white/10 flex items-center justify-between bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm sticky top-0 z-10">
                                    <div className="flex items-center gap-2">
                                        <div className="w-2 h-6 bg-emerald-500 rounded-full"></div>
                                        <h3 className="text-sm font-black text-slate-900 dark:text-white">{activeCollection.name}</h3>
                                    </div>
                                    <button 
                                        onClick={() => setIsAddingSticker(true)}
                                        className="flex items-center gap-2 text-xs font-black bg-emerald-500 text-brand-dark px-4 py-2 rounded-xl shadow-lg shadow-emerald-500/20 hover:scale-105 active:scale-95 transition-all"
                                    >
                                        <Plus size={16} /> إضافة ملصق جديد
                                    </button>
                                </div>

                                <div className="flex-1 overflow-y-auto p-6 scrollbar-hide">
                                    <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-4">
                                        {activeCollection.stickers.map(sticker => (
                                            <motion.div 
                                                layout
                                                initial={{ opacity: 0, scale: 0.8 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                key={sticker.id} 
                                                className="relative group aspect-square flex items-center justify-center bg-white dark:bg-slate-800 rounded-[24px] shadow-sm hover:shadow-xl hover:shadow-emerald-500/10 border border-black/5 dark:border-white/5 transition-all p-3"
                                            >
                                                <div className="w-full h-full flex items-center justify-center overflow-hidden">
                                                    {sticker.type === 'emoji' && <span className="text-3xl drop-shadow-sm">{sticker.content}</span>}
                                                    {sticker.type === 'text' && <RenderTextSticker content={sticker.content} scale={0.6} className="w-full h-full text-[6px] shrink-0 overflow-hidden flex items-center justify-center p-1 shadow-none border" />}
                                                    {sticker.type === 'icon' && (() => {
                                                        const IconComp = (LucideIcons as any)[sticker.content];
                                                        // Ensure IconComp is actually a component
                                                        return (IconComp && typeof IconComp === 'function') ? <IconComp size={32} className="text-emerald-500" strokeWidth={2.5} /> : <Package size={32} className="text-slate-200" />;
                                                    })()}
                                                    {sticker.type === 'image' && <img src={sticker.content} alt="sticker" className="w-full h-full object-contain" />}
                                                </div>
                                                <button 
                                                    onClick={() => handleDeleteSticker(sticker.id)}
                                                    className="absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 bg-rose-500 text-white p-1.5 rounded-full shadow-lg transform scale-90 transition-all hover:scale-110 active:scale-90"
                                                >
                                                    <X size={14} />
                                                </button>
                                            </motion.div>
                                        ))}
                                        {activeCollection.stickers.length === 0 && !isAddingSticker && (
                                            <div className="col-span-full py-20 flex flex-col items-center justify-center text-slate-400 gap-4 opacity-40">
                                                <div className="p-6 bg-slate-200 dark:bg-slate-800 rounded-full">
                                                    <Smile size={48} />
                                                </div>
                                                <div className="text-center">
                                                    <p className="text-sm font-black">هذه المجموعة فارغة</p>
                                                    <p className="text-[10px]">انقر على الزر أعلاه لإضافة ملصقاتك الأولى</p>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Add Sticker Overlay - IMPROVED LAYOUT */}
                                <AnimatePresence>
                                    {isAddingSticker && (
                                        <motion.div 
                                            initial={{ opacity: 0, y: 20 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            exit={{ opacity: 0, y: 20 }}
                                            className="absolute inset-x-4 bottom-4 top-4 bg-white dark:bg-slate-900 rounded-[32px] shadow-[0_0_50px_rgba(0,0,0,0.3)] z-20 flex flex-col border border-emerald-500/20 overflow-hidden"
                                        >
                                            <div className="p-5 border-b border-black/5 dark:border-white/5 flex items-center justify-between shrink-0">
                                                <h4 className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                                                    <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse"></div>
                                                    تجهيز ملصق جديد
                                                </h4>
                                                <button 
                                                    onClick={() => setIsAddingSticker(false)} 
                                                    className="p-2 hover:bg-black/5 dark:hover:bg-white/5 rounded-full transition-colors text-slate-400"
                                                >
                                                    <X size={24}/>
                                                </button>
                                            </div>

                                            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                                                {/* Selection Tabs */}
                                                <div className="flex p-1 bg-slate-100 dark:bg-slate-800 rounded-[20px] gap-1">
                                                    {(['emoji', 'text', 'icon', 'image'] as const).map(type => (
                                                        <button 
                                                            key={type}
                                                            onClick={() => setStickerType(type)} 
                                                            className={`flex-1 py-3 rounded-[16px] text-[11px] font-black flex items-center justify-center gap-2 transition-all ${stickerType === type ? 'bg-emerald-500 text-brand-dark shadow-lg' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
                                                        >
                                                            {type === 'emoji' && <Smile size={16} />}
                                                            {type === 'text' && <LucideIcons.Type size={16} />}
                                                            {type === 'icon' && <Package size={16} />}
                                                            {type === 'image' && <ImageIcon size={16} />}
                                                            {type === 'emoji' ? 'إيموجي' : type === 'text' ? 'نص' : type === 'icon' ? 'أيقونة' : 'صورة'}
                                                        </button>
                                                    ))}
                                                </div>

                                                {/* Preview Area & Input Area based on Type */}
                                                {stickerType !== 'text' ? (
                                                    <>
                                                        {/* Standard Emoji/Icon/Image Preview */}
                                                        <div className="flex flex-col items-center justify-center p-8 bg-slate-50 dark:bg-slate-800/30 rounded-[32px] border-2 border-dashed border-emerald-500/20 min-h-[140px]">
                                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4">معاينة</p>
                                                            <div className="w-24 h-24 bg-white dark:bg-slate-800 rounded-3xl shadow-xl flex items-center justify-center overflow-hidden p-2 border border-black/5">
                                                                {stickerType === 'emoji' && <span className="text-5xl">{stickerValue || '🎁'}</span>}
                                                                {stickerType === 'icon' && (() => {
                                                                    const IconComp = (LucideIcons as any)[stickerValue];
                                                                    return IconComp ? <IconComp size={48} className="text-emerald-500" strokeWidth={2.5} /> : <Package size={48} className="text-slate-200" />;
                                                                })()}
                                                                {stickerType === 'image' && <div className="text-slate-300"><ImageIcon size={48} /></div>}
                                                            </div>
                                                        </div>

                                                        {/* Standard Input Area */}
                                                        <div className="space-y-4">
                                                            {stickerType === 'emoji' && (
                                                                <div className="space-y-4">
                                                                    <div className="space-y-2">
                                                                        <label className="text-[10px] font-black text-slate-400 px-1">محتوى الملصق (إيموجي)</label>
                                                                        <input 
                                                                            autoFocus
                                                                            value={stickerValue}
                                                                            onChange={e => setStickerValue(e.target.value)}
                                                                            placeholder="أدخل ايموجي هنا..."
                                                                            className="w-full p-5 bg-slate-100 dark:bg-slate-800 rounded-2xl text-xl text-center outline-none border-2 border-transparent focus:border-emerald-500 font-black text-slate-900 dark:text-white transition-all shadow-inner"
                                                                            dir="auto"
                                                                        />
                                                                    </div>
                                                                    <button 
                                                                        disabled={!stickerValue.trim()}
                                                                        onClick={() => handleAddSticker()}
                                                                        className="w-full py-5 bg-emerald-500 text-brand-dark rounded-2xl font-black text-sm shadow-xl shadow-emerald-500/30 active:scale-[0.98] transition-all disabled:opacity-50 disabled:grayscale"
                                                                    >
                                                                        إضافة للمجموعة
                                                                    </button>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </>
                                                ) : (
                                                    /* --- PREMIUM ADVANCED STICKER STUDIO DISCIPLINE --- */
                                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" dir="rtl">
                                                        {/* Column 1: Live Interactive 3D/Floating Stand Preview */}
                                                        <div className="lg:col-span-5 flex flex-col gap-4">
                                                            <div className="bg-slate-100/60 dark:bg-slate-950/40 p-6 rounded-[28px] border border-black/5 dark:border-white/5 flex flex-col items-center justify-center min-h-[280px] relative overflow-hidden group">
                                                                {/* Grid Pattern BG */}
                                                                <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05] pointer-events-none bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:16px_16px]" />
                                                                
                                                                {/* Hologram Circle */}
                                                                <div className="absolute w-40 h-40 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none animate-pulse" />
                                                                
                                                                <div className="text-center z-10 scale-[1.3] transform-gpu transition-all hover:scale-[1.4] select-none">
                                                                    <RenderTextSticker 
                                                                        content={JSON.stringify({
                                                                            isAdvanced: true,
                                                                            text1: advText1,
                                                                            text2: advText2,
                                                                            fontFamily: advFontFamily,
                                                                            textColor: advTextColor,
                                                                            bgColor: advBgColor,
                                                                            bgGradient: advBgGradient,
                                                                            bgGradientTo: advBgGradientTo,
                                                                            borderWidth: advBorderWidth,
                                                                            borderStyle: advBorderStyle,
                                                                            borderColor: advBorderColor,
                                                                            borderRadius: advBorderRadius,
                                                                            iconName: advIconName,
                                                                            iconPosition: advIconPosition,
                                                                            iconColor: advIconColor,
                                                                            badgeStyle: advBadgeStyle,
                                                                            glow: advGlow,
                                                                            skew: advSkew,
                                                                            fontSize1: advFontSize1,
                                                                            fontSize2: advFontSize2,
                                                                            strokeText: advStrokeText
                                                                        })} 
                                                                        scale={1.2} 
                                                                        className="shadow-2xl" 
                                                                    />
                                                                 </div>
                                                                 
                                                                 <div className="absolute bottom-3 text-[9px] font-bold text-slate-400 flex items-center gap-1.5 opacity-60">
                                                                     <Wand2 size={10} className="text-emerald-500" /> معاينة تفاعلية حية
                                                                 </div>
                                                             </div>

                                                             {/* Instantly Save Button */}
                                                             <button 
                                                                 type="button"
                                                                 onClick={handleSaveAdvancedSticker}
                                                                 className="w-full py-4.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-2xl font-black text-xs shadow-xl shadow-emerald-500/20 hover:shadow-emerald-500/30 transition-all flex items-center justify-center gap-2 transform active:scale-[0.98]"
                                                             >
                                                                 <Save size={16} /> حفظ الملصق وإضافته للمجموعة
                                                             </button>
                                                         </div>

                                                         {/* Column 2: Deep Design Customizer Panel (lg:col-span-7) */}
                                                         <div className="lg:col-span-7 space-y-6 max-h-[460px] overflow-y-auto pr-2 pl-1 custom-scrollbar">
                                                             
                                                             {/* 1. Theme Presets / قوالب سريعة */}
                                                             <div className="space-y-2">
                                                                 <h5 className="text-[11px] font-black text-slate-400 flex items-center gap-1.5 uppercase">
                                                                     <Shuffle size={12} className="text-emerald-500" /> قوالب تصميم جاهزة بنقرة واحدة
                                                                 </h5>
                                                                 <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                                                     {STICKER_PRESETS.map((p, i) => (
                                                                         <button 
                                                                             key={i}
                                                                             type="button"
                                                                             onClick={() => applyPreset(p)}
                                                                             className="py-2.5 px-3 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border border-black/5 dark:border-white/5 hover:border-emerald-500/40 rounded-xl text-[10px] font-black text-slate-700 dark:text-slate-200 transition-all text-right flex items-center justify-between"
                                                                         >
                                                                             <span>{p.name}</span>
                                                                             <div className="w-2.5 h-2.5 rounded-full" style={{ background: p.bgColor }}></div>
                                                                         </button>
                                                                     ))}
                                                                 </div>
                                                             </div>

                                                             {/* 2. Text Content Fields / حقول النصوص */}
                                                             <div className="bg-white dark:bg-slate-800/40 p-4.5 rounded-[22px] border border-black/5 dark:border-white/4 space-y-4">
                                                                 <h5 className="text-[11px] font-black text-slate-800 dark:text-white flex items-center gap-1.5 border-b border-black/5 dark:border-white/5 pb-2">
                                                                     <LucideIcons.Type size={12} className="text-emerald-500" /> النصوص والعناوين
                                                                 </h5>
                                                                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                                     <div className="space-y-1.5">
                                                                         <label className="text-[9px] font-bold text-slate-400">النص الرئيسي (الأول)</label>
                                                                         <input 
                                                                             value={advText1}
                                                                             onChange={e => setAdvText1(e.target.value)}
                                                                             placeholder="مثال: جامد!"
                                                                             className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500/30 text-slate-900 dark:text-white font-medium text-center"
                                                                             maxLength={25}
                                                                         />
                                                                     </div>
                                                                     <div className="space-y-1.5">
                                                                         <label className="text-[9px] font-bold text-slate-400">النص الإضافي (الثاني)</label>
                                                                         <input 
                                                                             value={advText2}
                                                                             onChange={e => setAdvText2(e.target.value)}
                                                                             placeholder="مثال: ملصق خاص"
                                                                             className="w-full px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-xs outline-none focus:ring-2 focus:ring-emerald-500/30 text-slate-900 dark:text-white font-medium text-center"
                                                                             maxLength={25}
                                                                         />
                                                                     </div>
                                                                 </div>
                                                                 
                                                                 {/* Font Picker */}
                                                                 <div className="space-y-2">
                                                                     <label className="text-[9px] font-bold text-slate-400">نوع الخط العربي والانجليزي المتميز</label>
                                                                     <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                                                                         {['Cairo', 'Amiri', 'Tajawal', 'Almarai', 'Lalezar', 'Reem Kufi', 'Inter'].map(f => (
                                                                             <button 
                                                                                 key={f}
                                                                                 type="button"
                                                                                 onClick={() => setAdvFontFamily(f)}
                                                                                 style={{ fontFamily: f }}
                                                                                 className={`py-1.5 rounded-lg text-[9px] font-black border transition-all ${advFontFamily === f ? 'bg-emerald-500 border-emerald-500 text-brand-dark shadow-sm' : 'bg-slate-50 dark:bg-slate-800/50 border-black/5 dark:border-white/5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                                                                             >
                                                                                 {f === 'Cairo' ? 'القاهرة' : f === 'Amiri' ? 'أميـري' : f === 'Tajawal' ? 'تجول' : f === 'Almarai' ? 'المراعي' : f === 'Lalezar' ? 'لاليزار' : f === 'Reem Kufi' ? 'كوفي' : f}
                                                                             </button>
                                                                         ))}
                                                                     </div>
                                                                 </div>
                                                                 
                                                                 {/* Font Size Sliders */}
                                                                 <div className="grid grid-cols-2 gap-4 pt-1">
                                                                     <div className="space-y-1">
                                                                         <div className="flex justify-between items-center text-[9px] font-bold text-slate-400">
                                                                             <span>حجم الخط الأكبر</span>
                                                                             <span>{advFontSize1}px</span>
                                                                         </div>
                                                                         <input 
                                                                             type="range" min="10" max="24" 
                                                                             value={advFontSize1} 
                                                                             onChange={e => setAdvFontSize1(parseInt(e.target.value))}
                                                                             className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                                                                         />
                                                                     </div>
                                                                     <div className="space-y-1">
                                                                         <div className="flex justify-between items-center text-[9px] font-bold text-slate-400">
                                                                             <span>حجم الخط الأصغر</span>
                                                                             <span>{advFontSize2}px</span>
                                                                         </div>
                                                                         <input 
                                                                             type="range" min="6" max="18" 
                                                                             value={advFontSize2} 
                                                                             onChange={e => setAdvFontSize2(parseInt(e.target.value))}
                                                                             className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                                                                         />
                                                                     </div>
                                                                 </div>
                                                             </div>

                                                             {/* 3. Color Configurations / نظام الألوان والتدريجات */}
                                                             <div className="bg-white dark:bg-slate-800/40 p-4.5 rounded-[22px] border border-black/5 dark:border-white/5 space-y-4">
                                                                 <h5 className="text-[11px] font-black text-slate-800 dark:text-white flex items-center gap-1.5 border-b border-black/5 dark:border-white/5 pb-2">
                                                                     <Smile size={12} className="text-emerald-500" /> الألوان والأنماط البصرية
                                                                 </h5>
                                                                 
                                                                 {/* Text & Icon Color */}
                                                                 <div className="grid grid-cols-2 gap-4">
                                                                     <div className="space-y-1.5">
                                                                         <label className="text-[9px] font-bold text-slate-400">لون النصوص</label>
                                                                         <div className="flex gap-2">
                                                                             <input 
                                                                                 type="color" 
                                                                                 value={advTextColor} 
                                                                                 onChange={e => setAdvTextColor(e.target.value)}
                                                                                 className="w-7 h-7 rounded-lg border border-black/10 cursor-pointer overflow-hidden p-0 bg-transparent shrink-0"
                                                                             />
                                                                             <input 
                                                                                 type="text" 
                                                                                 value={advTextColor} 
                                                                                 onChange={e => setAdvTextColor(e.target.value)}
                                                                                 className="w-full px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[10px] uppercase font-mono text-center outline-none border border-transparent focus:border-emerald-500 text-slate-700 dark:text-slate-300"
                                                                             />
                                                                         </div>
                                                                     </div>
                                                                     <div className="space-y-1.5">
                                                                         <label className="text-[9px] font-bold text-slate-400">لون الأيقونة المرافقة</label>
                                                                         <div className="flex gap-2">
                                                                             <input 
                                                                                 type="color" 
                                                                                 value={advIconColor} 
                                                                                 onChange={e => setAdvIconColor(e.target.value)}
                                                                                 className="w-7 h-7 rounded-lg border border-black/10 cursor-pointer overflow-hidden p-0 bg-transparent shrink-0"
                                                                             />
                                                                             <input 
                                                                                 type="text" 
                                                                                 value={advIconColor} 
                                                                                 onChange={e => setAdvIconColor(e.target.value)}
                                                                                 className="w-full px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[10px] uppercase font-mono text-center outline-none border border-transparent focus:border-emerald-500 text-slate-700 dark:text-slate-300"
                                                                             />
                                                                         </div>
                                                                     </div>
                                                                 </div>

                                                                 {/* BG Gradient Option */}
                                                                 <div className="space-y-2">
                                                                     <div className="flex items-center justify-between">
                                                                         <label className="text-[9px] font-bold text-slate-400">تفعيل خلفية بتدريج لوني ذكي</label>
                                                                         <button 
                                                                             type="button" 
                                                                             onClick={() => setAdvBgGradient(!advBgGradient)}
                                                                             className={`w-9 h-5 rounded-full p-0.5 transition-colors relative flex items-center ${advBgGradient ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`}
                                                                         >
                                                                             <div className={`w-4 h-4 rounded-full bg-white shadow-md transform transition-transform ${advBgGradient ? 'translate-x-0' : 'translate-x-4'}`} />
                                                                         </button>
                                                                     </div>

                                                                     <div className="grid grid-cols-2 gap-4">
                                                                         <div className="space-y-1">
                                                                             <span className="text-[8px] font-bold text-slate-400">لون الخلفية (أو البداية)</span>
                                                                             <div className="flex gap-2">
                                                                                 <input 
                                                                                     type="color" 
                                                                                     value={advBgColor} 
                                                                                     onChange={e => setAdvBgColor(e.target.value)}
                                                                                     className="w-7 h-7 rounded-lg border border-black/10 cursor-pointer overflow-hidden p-0 bg-transparent shrink-0"
                                                                                 />
                                                                                 <input 
                                                                                     type="text" 
                                                                                     value={advBgColor} 
                                                                                     onChange={e => setAdvBgColor(e.target.value)}
                                                                                     className="w-full px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[10px] uppercase font-mono text-center outline-none text-slate-700 dark:text-slate-300"
                                                                                 />
                                                                             </div>
                                                                         </div>

                                                                         {advBgGradient && (
                                                                             <div className="space-y-1">
                                                                                 <span className="text-[8px] font-bold text-slate-500">لون نهاية التدريج</span>
                                                                                 <div className="flex gap-2">
                                                                                     <input 
                                                                                         type="color" 
                                                                                         value={advBgGradientTo} 
                                                                                         onChange={e => setAdvBgGradientTo(e.target.value)}
                                                                                         className="w-7 h-7 rounded-lg border border-black/10 cursor-pointer overflow-hidden p-0 bg-transparent shrink-0"
                                                                                     />
                                                                                     <input 
                                                                                         type="text" 
                                                                                         value={advBgGradientTo} 
                                                                                         onChange={e => setAdvBgGradientTo(e.target.value)}
                                                                                         className="w-full px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[10px] uppercase font-mono text-center outline-none text-slate-700 dark:text-slate-300"
                                                                                     />
                                                                                 </div>
                                                                             </div>
                                                                         )}
                                                                     </div>
                                                                 </div>
                                                             </div>

                                                             {/* 4. Shapes & Edge Borders / الأشكال والحواف الإبداعية */}
                                                             <div className="bg-white dark:bg-slate-800/40 p-4.5 rounded-[22px] border border-black/5 dark:border-white/5 space-y-4">
                                                                 <h5 className="text-[11px] font-black text-slate-800 dark:text-white flex items-center gap-1.5 border-b border-black/5 dark:border-white/5 pb-2">
                                                                     <Package size={12} className="text-emerald-500" /> قصات الحواف والأشكال الهندسية
                                                                 </h5>
                                                                 
                                                                 {/* Badge Shape Type */}
                                                                 <div className="space-y-2">
                                                                     <label className="text-[9px] font-bold text-slate-400">شكل وهيكل الملصق العام</label>
                                                                     <div className="grid grid-cols-3 gap-1.5 text-center">
                                                                         {[
                                                                             { id: 'standard', name: 'مستطيل مدور' },
                                                                             { id: 'pill', name: 'كبسولة دائرية' },
                                                                             { id: 'ticket', name: 'قصة تذكرة 🎟️' },
                                                                             { id: 'cloud', name: 'سحابة كرتون' },
                                                                             { id: 'shield', name: 'درع فاخر 🛡️' },
                                                                             { id: 'bubble', name: 'فقاعة محادثة' }
                                                                         ].map(sh => (
                                                                             <button 
                                                                                 key={sh.id}
                                                                                 type="button"
                                                                                 onClick={() => setAdvBadgeStyle(sh.id as any)}
                                                                                 className={`py-2 rounded-xl text-[9px] font-black border transition-all ${advBadgeStyle === sh.id ? 'bg-emerald-500 border-emerald-500 text-brand-dark' : 'bg-slate-50 dark:bg-slate-800/50 border-black/5 dark:border-white/5 text-slate-400 hover:text-slate-600'}`}
                                                                             >
                                                                                 {sh.name}
                                                                             </button>
                                                                         ))}
                                                                     </div>
                                                                 </div>

                                                                 {/* Borders system */}
                                                                 <div className="grid grid-cols-2 gap-4">
                                                                     <div className="space-y-1">
                                                                         <span className="text-[9px] font-bold text-slate-400">لون الإطار الخارجي</span>
                                                                         <div className="flex gap-2">
                                                                             <input 
                                                                                 type="color" 
                                                                                 value={advBorderColor} 
                                                                                 onChange={e => setAdvBorderColor(e.target.value)}
                                                                                 className="w-7 h-7 rounded-lg border border-black/10 cursor-pointer p-0 bg-transparent shrink-0"
                                                                             />
                                                                             <input 
                                                                                 type="text" 
                                                                                 value={advBorderColor} 
                                                                                 onChange={e => setAdvBorderColor(e.target.value)}
                                                                                 className="w-full px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg text-[10px] uppercase font-mono text-center outline-none text-slate-700 dark:text-slate-300"
                                                                             />
                                                                         </div>
                                                                     </div>
                                                                     <div className="space-y-1">
                                                                         <div className="flex justify-between text-[9px] font-bold text-slate-400">
                                                                             <span>سمك الإطار</span>
                                                                             <span>{advBorderWidth}px</span>
                                                                         </div>
                                                                         <input 
                                                                             type="range" min="0" max="6" 
                                                                             value={advBorderWidth} 
                                                                             onChange={e => setAdvBorderWidth(parseInt(e.target.value))}
                                                                             className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                                                                         />
                                                                     </div>
                                                                 </div>
                                                             </div>

                                                             {/* 5. Symbol & Icon selector / دمج الأيقونات المتطورة */}
                                                             <div className="bg-white dark:bg-slate-800/40 p-4.5 rounded-[22px] border border-black/5 dark:border-white/5 space-y-4">
                                                                 <h5 className="text-[11px] font-black text-slate-800 dark:text-white flex items-center gap-1.5 border-b border-black/5 dark:border-white/5 pb-2">
                                                                     <Wand2 size={12} className="text-emerald-500" /> دمج الرموز الإبداعية والأيقونات
                                                                 </h5>
                                                                 
                                                                 {/* Select pre-included popular icons */}
                                                                 <div className="space-y-1.5">
                                                                     <label className="text-[9px] font-bold text-slate-400">اختر أيقونة لدمجها مع الملصق</label>
                                                                     <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                                                                         {[
                                                                             { id: 'Flame', label: 'Flame 🔥' },
                                                                             { id: 'Zap', label: 'Zap ⚡' },
                                                                             { id: 'Star', label: 'Star ⭐' },
                                                                             { id: 'Heart', label: 'Heart ❤️' },
                                                                             { id: 'Crown', label: 'Crown 👑' },
                                                                             { id: 'Award', label: 'Badge 🏅' },
                                                                             { id: 'Shield', label: 'Shield 🛡️' },
                                                                             { id: 'Bell', label: 'Bell 🔔' },
                                                                             { id: 'Compass', label: 'Compass 🧭' },
                                                                             { id: 'Smile', label: 'Smile 😊' },
                                                                             { id: 'Sparkles', label: 'Spark ✨' },
                                                                             { id: 'Rocket', label: 'Rocket 🚀' }
                                                                         ].map(ic => {
                                                                             const IconComp = (LucideIcons as any)[ic.id];
                                                                             return (
                                                                                 <button 
                                                                                     key={ic.id}
                                                                                     type="button"
                                                                                     onClick={() => setAdvIconName(ic.id)}
                                                                                     className={`py-2 px-1 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all ${advIconName === ic.id ? 'bg-emerald-500 border-emerald-500 text-brand-dark shadow-md' : 'bg-slate-50 dark:bg-slate-800/20 border-black/5 dark:border-white/5 text-slate-400 hover:text-slate-600'}`}
                                                                                 >
                                                                                     {IconComp && typeof IconComp === 'function' && <IconComp size={16} />}
                                                                                     <span className="text-[7px] truncate max-w-full scale-90">{ic.id}</span>
                                                                                 </button>
                                                                             );
                                                                         })}
                                                                     </div>
                                                                 </div>

                                                                 {/* Icon placement positions */}
                                                                 <div className="space-y-2">
                                                                     <label className="text-[9px] font-bold text-slate-400">موقع تموضع الأيقونة بالنسبة للنص</label>
                                                                     <div className="grid grid-cols-4 gap-2">
                                                                         {[
                                                                             { id: 'before', name: 'قبل النص (يمين)' },
                                                                             { id: 'after', name: 'بعد النص (يسار)' },
                                                                             { id: 'top', name: 'في الأعلى ⬆️' },
                                                                             { id: 'bottom', name: 'في الأسفل ⬇️' }
                                                                         ].map(pos => (
                                                                             <button 
                                                                                 key={pos.id}
                                                                                 type="button"
                                                                                 onClick={() => setAdvIconPosition(pos.id as any)}
                                                                                 className={`py-1.5 rounded-lg text-[9px] font-black border transition-all ${advIconPosition === pos.id ? 'bg-emerald-500 border-emerald-500 text-brand-dark' : 'bg-slate-50 dark:bg-slate-800/10 border-black/5 dark:border-white/5 text-slate-400 hover:bg-slate-100'}`}
                                                                             >
                                                                                 {pos.name}
                                                                             </button>
                                                                         ))}
                                                                     </div>
                                                                 </div>
                                                             </div>

                                                             {/* 6. Special Effects & Glow / التأثيرات والميلان البصري */}
                                                             <div className="bg-white dark:bg-slate-800/40 p-4.5 rounded-[22px] border border-black/5 dark:border-white/5 space-y-4">
                                                                 <h5 className="text-[11px] font-black text-slate-800 dark:text-white flex items-center gap-1.5 border-b border-black/5 dark:border-white/5 pb-2">
                                                                     <Wand2 size={12} className="text-emerald-500" /> التأثيرات والمؤثرات الخاصة
                                                                 </h5>
                                                                 
                                                                 <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                                     {/* Outlined text */}
                                                                     <div className="flex items-center justify-between bg-slate-100/30 dark:bg-slate-800/20 px-3 py-2.5 rounded-xl border border-black/5">
                                                                         <span className="text-[9px] font-bold text-slate-400">حبر أسود جاف (حدد النص)</span>
                                                                         <button 
                                                                             type="button" 
                                                                             onClick={() => setAdvStrokeText(!advStrokeText)}
                                                                             className={`w-9 h-5 rounded-full p-0.5 transition-colors relative flex items-center ${advStrokeText ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`}
                                                                         >
                                                                             <div className={`w-4 h-4 rounded-full bg-white shadow-md transform transition-transform ${advStrokeText ? 'translate-x-0' : 'translate-x-4'}`} />
                                                                         </button>
                                                                     </div>

                                                                     {/* Special Glow toggle */}
                                                                     <div className="flex items-center justify-between bg-slate-100/30 dark:bg-slate-800/20 px-3 py-2.5 rounded-xl border border-black/5">
                                                                         <span className="text-[9px] font-bold text-slate-400">تأثير السطوع والوهج النيون</span>
                                                                         <button 
                                                                             type="button" 
                                                                             onClick={() => setAdvGlow(!advGlow)}
                                                                             className={`w-9 h-5 rounded-full p-0.5 transition-colors relative flex items-center ${advGlow ? 'bg-emerald-500' : 'bg-slate-200 dark:bg-slate-700'}`}
                                                                         >
                                                                             <div className={`w-4 h-4 rounded-full bg-white shadow-md transform transition-transform ${advGlow ? 'translate-x-0' : 'translate-x-4'}`} />
                                                                         </button>
                                                                     </div>

                                                                     {/* Rotation Skew Angle */}
                                                                     <div className="space-y-1 bg-slate-100/30 dark:bg-slate-800/20 px-3 py-2 rounded-xl border border-black/5">
                                                                         <span className="text-[9px] font-bold text-slate-400 block mb-1 text-right">درجة ميلان الرمز</span>
                                                                         <div className="flex gap-1">
                                                                             {[
                                                                                 { id: 'none', label: 'مستقيم' },
                                                                                 { id: 'left', label: 'يسار -3°' },
                                                                                 { id: 'right', label: 'يمين +3°' }
                                                                             ].map(sk => (
                                                                                 <button 
                                                                                     key={sk.id}
                                                                                     type="button"
                                                                                     onClick={() => setAdvSkew(sk.id as any)}
                                                                                     className={`flex-1 py-1 rounded text-[8px] font-black transition-all ${advSkew === sk.id ? 'bg-emerald-500 text-brand-dark' : 'bg-slate-200/50 dark:bg-slate-700/50 text-slate-400'}`}
                                                                                 >
                                                                                     {sk.label}
                                                                                 </button>
                                                                             ))}
                                                                         </div>
                                                                     </div>
                                                                 </div>
                                                             </div>

                                                         </div>
                                                     </div>
                                                 )}

                                                    {stickerType === 'icon' && (
                                                        <div className="flex flex-col gap-4">
                                                            <div className="relative">
                                                                <Search size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                                                                <input 
                                                                    value={iconSearch}
                                                                    onChange={e => setIconSearch(e.target.value)}
                                                                    placeholder="Search icons (English)..."
                                                                    className="w-full bg-slate-100 dark:bg-slate-800 pr-12 pl-4 py-4 rounded-2xl text-xs font-black outline-none border-2 border-transparent focus:border-emerald-500 text-slate-900 dark:text-white"
                                                                    dir="ltr"
                                                                />
                                                                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[9px] text-slate-400 font-bold hidden xs:block">English</span>
                                                            </div>
                                                            <div className="grid grid-cols-4 sm:grid-cols-6 gap-3 overflow-y-auto p-1 max-h-[220px] custom-scrollbar min-h-[100px]">
                                                                {filteredIcons.map(iconName => {
                                                                    const IconComp = (LucideIcons as any)[iconName];
                                                                    if (!IconComp || typeof IconComp !== 'function' || iconName === 'createLucideIcon' || iconName.includes('Lucide')) return null;
                                                                    return (
                                                                        <button 
                                                                            key={iconName}
                                                                            onClick={() => handleAddSticker(iconName, 'icon')}
                                                                            className={`aspect-square flex flex-col items-center justify-center gap-1 rounded-2xl border-2 transition-all p-2 ${stickerValue === iconName ? 'bg-emerald-500 border-emerald-500 text-brand-dark shadow-lg shadow-emerald-500/20' : 'bg-white dark:bg-slate-800 border-black/5 dark:border-white/5 hover:border-emerald-500/50 hover:bg-emerald-500/5 text-slate-400 hover:text-emerald-500'}`}
                                                                        >
                                                                            <IconComp size={20} />
                                                                            <span className="text-[7px] truncate w-full text-center opacity-50">{iconName}</span>
                                                                        </button>
                                                                    );
                                                                })}
                                                                {filteredIcons.length === 0 && (
                                                                    <div className="col-span-full py-10 text-center text-slate-400 text-[10px] font-bold">
                                                                        لم نجد أيقونة بهذا الاسم (تأكد من الكتابة بالإنجليزية)
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {stickerType === 'image' && (
                                                        <div className="flex flex-col items-center justify-center p-10 border-2 border-dashed border-emerald-500/30 rounded-[32px] gap-6 bg-emerald-500/5 relative overflow-hidden group">
                                                            <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></div>
                                                            <label className="cursor-pointer flex flex-col items-center gap-4 w-full h-full justify-center z-10">
                                                                {isUploading ? (
                                                                    <div className="flex flex-col items-center gap-3">
                                                                        <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
                                                                        <span className="text-sm font-black text-emerald-500">جاري معالجة الصورة...</span>
                                                                    </div>
                                                                ) : (
                                                                    <>
                                                                        <div className="p-6 bg-white dark:bg-slate-800 text-emerald-500 rounded-3xl shadow-xl group-hover:scale-110 transition-transform">
                                                                            <ImageIcon size={48} />
                                                                        </div>
                                                                        <div className="text-center">
                                                                            <p className="text-sm font-black text-slate-700 dark:text-slate-200">اختر صورة من معرض الصور</p>
                                                                            <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-wider">الحد الأقصى المفضل: 800 كيلوبايت</p>
                                                                        </div>
                                                                        <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                                                                    </>
                                                                )}
                                                            </label>
                                                        </div>
                                                    )}
                                                </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </>
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8 text-center gap-6">
                                <div className="p-10 bg-slate-100 dark:bg-slate-800 rounded-[48px] relative group">
                                    <div className="absolute inset-0 bg-emerald-500 rounded-[48px] scale-0 group-hover:scale-105 transition-transform duration-500 opacity-10"></div>
                                    <Package size={80} className="opacity-20 relative z-10" />
                                </div>
                                <div className="space-y-2 max-w-xs">
                                    <h3 className="text-xl font-black text-slate-700 dark:text-slate-200">ابدأ بإنشاء أول مجموعة</h3>
                                    <p className="text-[11px] leading-relaxed">نظّم تفاعلاتك في مجموعات مخصصة (مثلاً: تعبيرات، نكات، ردود سريعة). يمكنك إضافة إيموجي، نصوص، أو حتى صور من جهازك!</p>
                                </div>
                                <button 
                                    onClick={() => setIsCreatingCollection(true)}
                                    className="bg-emerald-500 text-brand-dark px-10 py-4 rounded-2xl text-sm font-black shadow-2xl shadow-emerald-500/40 hover:scale-105 active:scale-95 transition-all"
                                >
                                    إنشاء مجموعة الآن
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </motion.div>
        </motion.div>
    );
};
