import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Zap, Shield, Smartphone, Bell, Check, ArrowRight, X, Info } from 'lucide-react';
import { Button } from './Button';
import { settingsService } from '../services/SettingsService';

interface OfflineOnboardingProps {
    onClose: () => void;
}

export const OfflineOnboarding = React.forwardRef<HTMLDivElement, OfflineOnboardingProps>(({ onClose }, ref) => {
    const [step, setStep] = React.useState(1);

    const handleFinish = async () => {
        await settingsService.set('hasSeenOfflineOnboarding', true);
        onClose();
    };

    const steps = [
        {
            title: 'العمل في الخلفية (أوفلاين)',
            desc: 'يمكنك الآن البقاء مرئياً ومتاحاً لاستقبال المكالمات حتى لو كان التطبيق مغلقاً تماماً.',
            icon: Zap,
            color: 'amber'
        },
        {
            title: 'توفير البطارية',
            desc: 'تم تحسين استهلاك الموارد ليعمل التطبيق بكفاءة عالية، حيث يتم إرسال إشارة التواجد كل 15 ثانية فقط.',
            icon: Shield,
            color: 'emerald'
        },
        {
            title: 'الإعدادات السريعة',
            desc: 'يمكنك إضافة زر "المناداة أوفلاين" إلى شريط الإعدادات السريعة لهاتفك لتفعيله بلمسة واحدة من أي مكان.',
            icon: Smartphone,
            color: 'blue'
        }
    ];

    const currentStep = steps[step - 1];

    return (
        <motion.div 
            ref={ref}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-6"
        >
            <motion.div 
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                className="bg-white dark:bg-brand-surface w-full max-w-sm rounded-[3rem] overflow-hidden shadow-2xl relative"
            >
                <button 
                    onClick={onClose}
                    className="absolute top-6 right-6 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors z-10"
                >
                    <X size={24} />
                </button>

                <div className="p-8 pt-12 flex flex-col items-center text-center space-y-8">
                    <AnimatePresence mode="wait">
                        <motion.div 
                            key={step}
                            initial={{ opacity: 0, x: 20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            className="flex flex-col items-center space-y-6"
                        >
                            <div className={`w-24 h-24 rounded-[2.5rem] bg-${currentStep.color}-500/10 text-${currentStep.color}-500 flex items-center justify-center shadow-lg shadow-${currentStep.color}-500/10`}>
                                <currentStep.icon size={48} />
                            </div>
                            
                            <div className="space-y-3">
                                <h3 className="text-2xl font-black text-slate-800 dark:text-white">{currentStep.title}</h3>
                                <p className="text-sm font-bold text-slate-500 dark:text-slate-400 leading-relaxed px-4">
                                    {currentStep.desc}
                                </p>
                            </div>
                        </motion.div>
                    </AnimatePresence>

                    <div className="flex gap-2">
                        {steps.map((_, i) => (
                            <div 
                                key={i}
                                className={`h-1.5 rounded-full transition-all duration-300 ${step === i + 1 ? 'w-8 bg-amber-500' : 'w-2 bg-slate-200 dark:bg-slate-800'}`}
                            />
                        ))}
                    </div>

                    <div className="w-full pt-4">
                        {step < steps.length ? (
                            <Button 
                                onClick={() => setStep(s => s + 1)}
                                fullWidth
                                className="h-14 rounded-2xl text-base font-black bg-slate-800 dark:bg-white dark:text-slate-900"
                                icon={<ArrowRight size={20} />}
                            >
                                التالي
                            </Button>
                        ) : (
                            <Button 
                                onClick={handleFinish}
                                fullWidth
                                className="h-14 rounded-2xl text-base font-black bg-amber-500 hover:bg-amber-600 shadow-lg shadow-amber-500/20"
                                icon={<Check size={20} />}
                            >
                                ابدأ الآن
                            </Button>
                        )}
                    </div>
                </div>

                {step === 3 && (
                    <div className="p-6 bg-blue-500/5 border-t border-blue-500/10 flex items-start gap-3">
                        <Info size={16} className="text-blue-500 mt-0.5 shrink-0" />
                        <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 leading-relaxed">
                            ملاحظة: لإضافة الزر، اسحب شريط الإشعارات مرتين، اضغط على أيقونة القلم (تعديل)، ثم اسحب أيقونة "المناداة أوفلاين" إلى الأعلى.
                        </p>
                    </div>
                )}
            </motion.div>
        </motion.div>
    );
});
