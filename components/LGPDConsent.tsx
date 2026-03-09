
import React, { useState, useEffect } from 'react';
import { Shield, X, Check } from 'lucide-react';

interface LGPDConsentProps {
    onAccept: () => void;
    onViewPrivacy: () => void;
}

export const CookieBanner: React.FC<LGPDConsentProps> = ({ onAccept, onViewPrivacy }) => {
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        const consent = localStorage.getItem('onbio_cookie_consent');
        if (!consent) {
            const timer = setTimeout(() => setIsVisible(true), 1500);
            return () => clearTimeout(timer);
        }
    }, []);

    const handleAccept = () => {
        localStorage.setItem('onbio_cookie_consent', 'true');
        localStorage.setItem('onbio_cookie_consent_date', new Date().toISOString());
        setIsVisible(false);
        onAccept();
    };

    if (!isVisible) return null;

    return (
        <div className="fixed bottom-6 left-6 right-6 md:left-auto md:right-8 md:max-w-md z-[100] animate-in slide-in-from-bottom-10 duration-700">
            <div className="bg-white/95 backdrop-blur-md p-6 rounded-[2.5rem] border border-slate-200 shadow-2xl flex flex-col gap-4">
                <div className="flex items-start gap-4">
                    <div className="w-12 h-12 bg-emerald-50 text-emerald-600 rounded-2xl flex items-center justify-center shrink-0">
                        <Shield size={24} />
                    </div>
                    <div className="flex-1">
                        <h4 className="font-black text-slate-900 text-sm uppercase tracking-tight">Privacidade e Cookies</h4>
                        <p className="text-xs text-slate-500 font-medium leading-relaxed mt-1">
                            Utilizamos cookies para aprimorar sua experiência e garantir a segurança do seu checkout, em conformidade com a LGPD.
                        </p>
                    </div>
                    <button onClick={() => setIsVisible(false)} className="text-slate-300 hover:text-slate-500 transition-colors">
                        <X size={20} />
                    </button>
                </div>

                <div className="flex items-center gap-3 mt-2">
                    <button
                        onClick={onViewPrivacy}
                        className="flex-1 text-[10px] font-black uppercase tracking-widest text-[#002b5c] hover:underline transition-all"
                    >
                        Ver Detalhes
                    </button>
                    <button
                        onClick={handleAccept}
                        className="flex-[2] bg-[#002b5c] text-white py-3 rounded-xl font-black text-[10px] uppercase tracking-widest shadow-lg shadow-blue-100 hover:brightness-110 active:scale-95 transition-all"
                    >
                        Aceitar e Continuar
                    </button>
                </div>
            </div>
        </div>
    );
};

interface ConsentCheckboxProps {
    id: string;
    label: React.ReactNode;
    checked: boolean;
    onChange: (checked: boolean) => void;
    required?: boolean;
}

export const ConsentCheckbox: React.FC<ConsentCheckboxProps> = ({ id, label, checked, onChange, required }) => {
    return (
        <div className="flex items-start gap-3 group">
            <div className="relative flex items-center mt-0.5">
                <input
                    type="checkbox"
                    id={id}
                    checked={checked}
                    onChange={(e) => onChange(e.target.checked)}
                    required={required}
                    className="peer appearance-none w-5 h-5 border-2 border-slate-200 rounded-lg bg-white checked:bg-emerald-500 checked:border-emerald-500 transition-all cursor-pointer hover:border-emerald-300 outline-none"
                />
                <Check size={14} className="absolute left-0.5 pointer-events-none text-white opacity-0 peer-checked:opacity-100 transition-opacity" strokeWidth={4} />
            </div>
            <label htmlFor={id} className="text-[11px] text-slate-500 font-medium leading-relaxed cursor-pointer select-none group-hover:text-slate-700 transition-colors">
                {label} {required && <span className="text-red-400">*</span>}
            </label>
        </div>
    );
};
