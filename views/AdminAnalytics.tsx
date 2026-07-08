import React, { useState, useEffect } from 'react';
import { getFunnelMetrics, getEventTimeSeries } from '../src/services/analytics';
import { FunnelMetrics } from '../types';
import { TrendingUp, MousePointerClick, ShoppingCart, CreditCard, CheckCircle, Calendar, RefreshCw } from 'lucide-react';

export const AdminAnalytics: React.FC = () => {
  const [metrics, setMetrics] = useState<FunnelMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<30 | 7 | 1>(30); // days

  const fetchMetrics = async () => {
    setLoading(true);
    try {
      const to = new Date();
      const from = new Date();
      from.setDate(to.getDate() - period);
      
      const data = await getFunnelMetrics(from, to);
      setMetrics(data);
    } catch (err) {
      console.error('Error fetching analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, [period]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-800 tracking-tight">Desempenho de Vendas</h2>
          <p className="text-sm text-slate-500 font-medium">Monitore a conversão do funil da sua loja</p>
        </div>
        <div className="flex items-center gap-3">
          <select 
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value) as any)}
            className="bg-white border border-slate-200 text-sm rounded-xl px-4 py-2 font-medium focus:ring-2 focus:ring-indigo-500"
          >
            <option value={1}>Hoje</option>
            <option value={7}>Últimos 7 dias</option>
            <option value={30}>Últimos 30 dias</option>
          </select>
          <button onClick={fetchMetrics} className="p-2 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 transition-colors">
            <RefreshCw size={20} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
        </div>
      ) : metrics ? (
        <div className="space-y-8">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-2">
              <div className="flex items-center gap-3 text-slate-500">
                <MousePointerClick size={20} />
                <span className="text-sm font-bold">Visualizações (Cliques)</span>
              </div>
              <div className="text-3xl font-black text-slate-800">{metrics.productClicks}</div>
            </div>
            
            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-2">
              <div className="flex items-center gap-3 text-indigo-500">
                <ShoppingCart size={20} />
                <span className="text-sm font-bold">Adições ao Carrinho</span>
              </div>
              <div className="text-3xl font-black text-slate-800">{metrics.addToCart}</div>
              <div className="text-xs font-medium text-slate-400">
                Conversão: <span className="text-emerald-600 font-bold">{metrics.conversionClickToCart.toFixed(1)}%</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-2">
              <div className="flex items-center gap-3 text-amber-500">
                <CreditCard size={20} />
                <span className="text-sm font-bold">Início de Checkout</span>
              </div>
              <div className="text-3xl font-black text-slate-800">{metrics.checkoutStart}</div>
              <div className="text-xs font-medium text-slate-400">
                Conversão: <span className="text-emerald-600 font-bold">{metrics.conversionCartToCheckout.toFixed(1)}%</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col gap-2">
              <div className="flex items-center gap-3 text-emerald-500">
                <CheckCircle size={20} />
                <span className="text-sm font-bold">Pagamentos Sucesso</span>
              </div>
              <div className="text-3xl font-black text-slate-800">{metrics.paymentSuccess}</div>
              <div className="text-xs font-medium text-slate-400">
                Conversão: <span className="text-emerald-600 font-bold">{metrics.conversionCheckoutToPayment.toFixed(1)}%</span>
              </div>
            </div>
          </div>

          {/* Funnel Visualization */}
          <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
            <h3 className="text-lg font-bold text-slate-800 mb-6 flex items-center gap-2">
              <TrendingUp size={20} className="text-indigo-600"/>
              Funil de Conversão Total
            </h3>
            
            <div className="space-y-6">
              {[
                { label: 'Cliques', val: metrics.productClicks, color: 'bg-slate-800', width: 100 },
                { label: 'Carrinho', val: metrics.addToCart, color: 'bg-indigo-500', width: metrics.productClicks ? (metrics.addToCart/metrics.productClicks)*100 : 0 },
                { label: 'Checkout', val: metrics.checkoutStart, color: 'bg-amber-500', width: metrics.productClicks ? (metrics.checkoutStart/metrics.productClicks)*100 : 0 },
                { label: 'Vendas', val: metrics.paymentSuccess, color: 'bg-emerald-500', width: metrics.productClicks ? (metrics.paymentSuccess/metrics.productClicks)*100 : 0 }
              ].map((step, idx) => (
                <div key={idx} className="flex items-center gap-4">
                  <div className="w-24 text-right text-sm font-bold text-slate-600">{step.label}</div>
                  <div className="flex-1 bg-slate-100 rounded-full h-8 overflow-hidden relative">
                    <div 
                      className={`h-full ${step.color} transition-all duration-1000 flex items-center px-4`}
                      style={{ width: `${Math.max(step.width, 2)}%` }} // min width 2% so it's visible if > 0
                    >
                      {step.width >= 10 && <span className="text-white text-xs font-bold">{step.width.toFixed(1)}%</span>}
                    </div>
                  </div>
                  <div className="w-16 font-black text-slate-800">{step.val}</div>
                </div>
              ))}
            </div>
            
            <div className="mt-8 pt-6 border-t border-slate-100 text-center">
              <span className="text-sm text-slate-500 font-medium">Conversão Global (Cliques → Venda): </span>
              <span className="text-2xl font-black text-emerald-600 ml-2">{metrics.conversionTotal.toFixed(2)}%</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center py-10 text-slate-500 font-medium">Nenhum dado encontrado para o período.</div>
      )}
    </div>
  );
};
