import React, { useState, useEffect } from 'react';
import { Clock } from 'lucide-react';

export const PixTimer: React.FC<{ createdAt?: string | Date }> = ({ createdAt }) => {
  const [timeLeft, setTimeLeft] = useState(60 * 60);

  useEffect(() => {
    let initialTimeLeft = 60 * 60;
    
    if (createdAt) {
      const createdDate = new Date(createdAt);
      const expiryDate = new Date(createdDate.getTime() + 60 * 60 * 1000); // 60 min
      const now = new Date();
      initialTimeLeft = Math.max(0, Math.floor((expiryDate.getTime() - now.getTime()) / 1000));
    }
    
    setTimeLeft(initialTimeLeft);

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [createdAt]);

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  if (timeLeft === 0) {
    return (
      <div className="flex items-center justify-center gap-2 text-red-500 bg-red-50 py-2 px-4 rounded-xl mt-3 font-black text-xs uppercase tracking-widest border border-red-100">
        <Clock size={14} /> PIX Expirado
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-2 text-orange-600 bg-orange-50 py-2 px-4 rounded-xl mt-3 font-black text-xs uppercase tracking-widest border border-orange-100">
      <Clock size={14} /> Expira em: {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
    </div>
  );
};
