
import React from 'react';
import { ShieldAlert, CheckCircle, AlertCircle, AlertTriangle } from 'lucide-react';

interface AlertProps {
    type: 'error' | 'success' | 'info' | 'warning';
    message: string;
}

export const Alert: React.FC<AlertProps> = ({ type, message }) => {
    const styles = {
        error: 'bg-red-50 border-red-100 text-red-600',
        success: 'bg-emerald-50 border-emerald-100 text-emerald-600',
        info: 'bg-blue-50 border-blue-100 text-blue-600',
        warning: 'bg-amber-50 border-amber-100 text-amber-600'
    };

    const Icons = {
        error: <ShieldAlert size={16} />,
        success: <CheckCircle size={16} />,
        info: <AlertCircle size={16} />,
        warning: <AlertTriangle size={16} />
    };

    return (
        <div className={`flex items-center gap-3 p-4 rounded-2xl border ${styles[type]} animate-in slide-in-from-top-2 duration-300 shadow-sm mb-4`}>
            {Icons[type]}
            <p className="text-[10px] font-black uppercase tracking-widest leading-tight">{message}</p>
        </div>
    );
};
