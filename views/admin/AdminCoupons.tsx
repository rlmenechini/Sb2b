import React, { useState } from 'react';
import { Search, Edit, Trash2, Calendar, Ticket, X, ChevronDown, ArrowLeft, ArrowRight, Filter } from 'lucide-react';
import { Coupon } from '../../types';

interface AdminCouponsProps {
  coupons: Coupon[];
  onUpdateCoupons: (coupons: Coupon[]) => void;
}

const ITEMS_PER_PAGE = 20;

const formatCurrency = (value: number | string | undefined | null) => {
  if (value === undefined || value === null) return '0,00';
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(num)) return '0,00';
  return num.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const AdminCoupons: React.FC<AdminCouponsProps> = ({ coupons, onUpdateCoupons }) => {
  const [showCouponFilters, setShowCouponFilters] = useState(false);
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [couponSearchTerm, setCouponSearchTerm] = useState('');
  const [couponsPage, setCouponsPage] = useState(1);
  const [couponForm, setCouponForm] = useState({
    code: '',
    type: 'PERCENT',
    value: '',
    minOrderValue: '',
    expiryDate: '',
    isFreeShipping: false,
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    isSingleUse: false,
    isActive: true
  });

  const handleCouponSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Coupon = {
      id: editingCoupon ? editingCoupon.id : `cpn_${Date.now()}`,
      code: couponForm.code.toUpperCase(),
      type: couponForm.type as 'PERCENT' | 'FIXED',
      value: couponForm.type === 'PERCENT' ? parseFloat(couponForm.value) / 100 : parseFloat(couponForm.value),
      minOrderValue: parseFloat(couponForm.minOrderValue) || 0,
      usageCount: editingCoupon ? editingCoupon.usageCount : 0,
      expiryDate: couponForm.expiryDate || undefined,
      isFreeShipping: couponForm.isFreeShipping,
      startDate: couponForm.startDate || undefined,
      endDate: couponForm.endDate || undefined,
      startTime: couponForm.startTime || undefined,
      endTime: couponForm.endTime || undefined,
      isSingleUse: couponForm.isSingleUse,
      isActive: couponForm.isActive
    };

    if (editingCoupon) {
      onUpdateCoupons(coupons.map(c => c.id === editingCoupon.id ? data : c));
    } else {
      onUpdateCoupons([...coupons, data]);
    }

    setCouponForm({
      code: '',
      type: 'PERCENT',
      value: '',
      minOrderValue: '',
      expiryDate: '',
      isFreeShipping: false,
      startDate: '',
      endDate: '',
      startTime: '',
      endTime: '',
      isSingleUse: false,
      isActive: true
    });
    setShowCouponForm(false);
    setEditingCoupon(null);
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho do Módulo */}
      <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
        <div>
          <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Cupons</h3>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de códigos promocionais, descontos e frete grátis</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setEditingCoupon(null);
              setCouponForm({
                code: '',
                type: 'PERCENT',
                value: '',
                minOrderValue: '',
                expiryDate: '',
                isFreeShipping: false,
                startDate: '',
                endDate: '',
                startTime: '',
                endTime: '',
                isSingleUse: false,
                isActive: true
              });
              setShowCouponForm(true);
            }}
            className="bg-[#002b5c] text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:brightness-110 transition-all shadow-md active:scale-95 whitespace-nowrap"
          >
            <Ticket size={15} /> Novo Cupom
          </button>
          <button
            onClick={() => setShowCouponFilters(!showCouponFilters)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showCouponFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
          >
            <Filter size={14} /> Filtrar
          </button>
        </div>
      </div>

      {/* Filtros */}
      {showCouponFilters && (
        <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm animate-in slide-in-from-top-2 duration-200">
          <div className="relative w-full max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Pesquisar cupons..."
              value={couponSearchTerm}
              onChange={e => setCouponSearchTerm(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 px-10 py-2.5 rounded-xl font-medium text-sm outline-none focus:border-[#002b5c] transition-all"
            />
          </div>
        </div>
      )}

      {showCouponForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col">
            <div className="bg-[#2d3748] px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center">
                  <Ticket size={14} className="text-white" />
                </div>
                <h3 className="text-xs font-black uppercase text-white tracking-wider">{editingCoupon ? 'Editar Cupom' : 'Criar Novo Cupom'}</h3>
              </div>
              <button onClick={() => setShowCouponForm(false)} className="p-1.5 text-white/60 hover:text-white rounded-lg hover:bg-white/10 transition-all">
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCouponSubmit} className="p-4 space-y-2.5">
              {/* Código + Valor Mínimo */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Código</label>
                  <input
                    required
                    placeholder="EX: VERÃO20"
                    value={couponForm.code}
                    onChange={e => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                    className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold uppercase outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Mínimo do Pedido <span className="normal-case text-slate-300">(opc)</span></label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="R$ 0,00"
                    value={couponForm.minOrderValue}
                    onChange={e => setCouponForm({ ...couponForm, minOrderValue: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                  />
                </div>
              </div>

              {/* Tipo + Valor */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Tipo</label>
                  <div className="relative">
                    <select
                      value={couponForm.type}
                      onChange={e => setCouponForm({ ...couponForm, type: e.target.value as any })}
                      className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold appearance-none cursor-pointer outline-none focus:border-[#2d3748] transition-all"
                    >
                      <option value="PERCENT">% Porcentagem</option>
                      <option value="FIXED">R$ Fixo</option>
                    </select>
                    <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={12} />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Valor</label>
                  <input
                    required
                    type="number"
                    step="0.01;0.1"
                    placeholder="Valor"
                    value={couponForm.value}
                    onChange={e => setCouponForm({ ...couponForm, value: e.target.value })}
                    className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                  />
                </div>
              </div>

              {/* Vigência */}
              <div className="rounded-xl border border-slate-100 overflow-hidden">
                <div className="bg-slate-50 px-3 py-1 border-b border-slate-100">
                  <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Vigência <span className="normal-case text-slate-300">(opcional)</span></span>
                </div>
                <div className="p-2.5 grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[8px] font-black uppercase text-slate-400 ml-0.5">Data início</label>
                    <input
                      type="date"
                      value={couponForm.startDate}
                      onChange={e => setCouponForm({ ...couponForm, startDate: e.target.value })}
                      className="w-full bg-white border border-slate-100 px-2 py-1.5 rounded-lg text-xs font-bold outline-none focus:border-[#2d3748] transition-all"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-black uppercase text-slate-400 ml-0.5">Hora início</label>
                    <input
                      type="time"
                      value={couponForm.startTime}
                      onChange={e => setCouponForm({ ...couponForm, startTime: e.target.value })}
                      className="w-full bg-white border border-slate-100 px-2 py-1.5 rounded-lg text-xs font-bold outline-none focus:border-[#2d3748] transition-all"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-black uppercase text-slate-400 ml-0.5">Data limite</label>
                    <input
                      type="date"
                      value={couponForm.endDate || couponForm.expiryDate}
                      onChange={e => setCouponForm({ ...couponForm, endDate: e.target.value, expiryDate: e.target.value })}
                      className="w-full bg-white border border-slate-100 px-2 py-1.5 rounded-lg text-xs font-bold outline-none focus:border-[#2d3748] transition-all"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-black uppercase text-slate-400 ml-0.5">Hora limite</label>
                    <input
                      type="time"
                      value={couponForm.endTime}
                      onChange={e => setCouponForm({ ...couponForm, endTime: e.target.value })}
                      className="w-full bg-white border border-slate-100 px-2 py-1.5 rounded-lg text-xs font-bold outline-none focus:border-[#2d3748] transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  {
                    key: 'isSingleUse',
                    label: 'Uso Único',
                    desc: 'Inativado após o 1º uso',
                    checked: couponForm.isSingleUse,
                    onChange: (v: boolean) => setCouponForm({ ...couponForm, isSingleUse: v }),
                  },
                  {
                    key: 'isActive',
                    label: 'Cupom Ativo',
                    desc: 'Uso imediato',
                    checked: couponForm.isActive,
                    onChange: (v: boolean) => setCouponForm({ ...couponForm, isActive: v }),
                  },
                  {
                    key: 'isFreeShipping',
                    label: 'Frete Grátis',
                    desc: 'Zera frete do pedido',
                    checked: couponForm.isFreeShipping,
                    onChange: (v: boolean) => setCouponForm({ ...couponForm, isFreeShipping: v }),
                  },
                ].map(item => (
                  <label key={item.key} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-50 border border-slate-100 rounded-xl cursor-pointer hover:border-slate-200 transition-all group">
                    <div className="min-w-0">
                      <p className="text-[10px] font-black text-slate-700 leading-tight">{item.label}</p>
                      <p className="text-[8px] text-slate-400 truncate">{item.desc}</p>
                    </div>
                    <div
                      onClick={() => item.onChange(!item.checked)}
                      className={`relative w-8 h-4.5 rounded-full transition-colors flex-shrink-0 cursor-pointer ${item.checked ? 'bg-[#2d3748]' : 'bg-slate-200'}`}
                      style={{ width: 32, height: 18 }}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 w-[14px] h-[14px] bg-white rounded-full shadow transition-transform ${item.checked ? 'translate-x-[14px]' : 'translate-x-0'}`}
                      />
                    </div>
                  </label>
                ))}
              </div>

              {/* Botões */}
              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setShowCouponForm(false)}
                  className="flex-1 bg-slate-100 text-slate-600 py-2.5 rounded-lg text-xs font-black uppercase hover:bg-slate-200 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-[#2d3748] text-white py-2.5 rounded-lg text-xs font-black uppercase shadow hover:brightness-110 transition-all"
                >
                  {editingCoupon ? 'Salvar' : 'Criar Cupom'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-sm">
        <table className="w-full text-left">
          <thead className="bg-slate-50 text-slate-400 text-[9px] uppercase font-black tracking-widest border-b border-slate-100">
            <tr>
              <th className="px-4 py-3">Cupom</th>
              <th className="px-4 py-3">Desconto</th>
              <th className="px-4 py-3">Min. Pedido</th>
              <th className="px-4 py-3">Vencimento</th>
              <th className="px-4 py-3">Usos</th>
              <th className="px-4 py-3 text-right">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(() => {
              const filtered = coupons.filter(c => (c.code || '').toLowerCase().includes((couponSearchTerm || '').toLowerCase()));
              const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
              const paginated = filtered.slice((couponsPage - 1) * ITEMS_PER_PAGE, couponsPage * ITEMS_PER_PAGE);

              return (
                <>
                  {paginated.map(c => (
                    <tr key={c.id} className="hover:bg-slate-50 group transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <p className="font-black text-[#002b5c] italic text-sm">{c.code}</p>
                          {c.isSingleUse && (
                            <span className="bg-[#6366f1]/10 text-[#6366f1] text-[8px] font-bold px-1.5 py-0.5 rounded uppercase">Uso Único</span>
                          )}
                          {c.isActive === false && (
                            <span className="bg-red-50 text-red-600 text-[8px] font-bold px-1.5 py-0.5 rounded uppercase">Inativo</span>
                          )}
                        </div>
                        <p className="text-[9px] font-mono text-slate-400 uppercase tracking-tighter">ID: {c.id.split('_')[1]}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase ${c.type === 'PERCENT' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'}`}>
                          {c.type === 'PERCENT' ? `${(c.value * 100).toFixed(0)}% OFF` : `R$ ${formatCurrency(c.value)} OFF`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm font-bold text-slate-600">
                        {c.minOrderValue && c.minOrderValue > 0 ? `R$ ${formatCurrency(c.minOrderValue)}` : 'Sem mínimo'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <Calendar size={14} className={c.expiryDate && new Date(c.expiryDate + 'T23:59:59') < new Date() ? 'text-red-400' : 'text-slate-300'} />
                          <p className={`text-[10px] font-bold uppercase ${c.expiryDate && new Date(c.expiryDate + 'T23:59:59') < new Date() ? 'text-red-500' : 'text-slate-500'}`}>
                            {c.expiryDate ? new Date(c.expiryDate + 'T23:59:59').toLocaleDateString('pt-BR') : 'Sem expiração'}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <p className="font-black text-slate-900 text-sm">{c.usageCount}</p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => {
                              setEditingCoupon(c);
                              setCouponForm({
                                code: c.code,
                                type: c.type,
                                value: c.type === 'PERCENT' ? (c.value * 100).toString() : c.value.toString(),
                                minOrderValue: c.minOrderValue?.toString() || '',
                                expiryDate: c.expiryDate || '',
                                isFreeShipping: c.isFreeShipping || false,
                                startDate: c.startDate || '',
                                endDate: c.endDate || '',
                                startTime: c.startTime || '',
                                endTime: c.endTime || '',
                                isSingleUse: c.isSingleUse || false,
                                isActive: c.isActive !== false
                              });
                              setShowCouponForm(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-[#002b5c] hover:bg-slate-100 rounded-lg transition-all"
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            onClick={() => onUpdateCoupons(coupons.filter(cp => cp.id !== c.id))}
                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {totalPages > 1 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-3 bg-slate-50 border-t border-slate-100">
                        <div className="flex items-center justify-between">
                          <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {couponsPage} de {totalPages}</p>
                          <div className="flex gap-2">
                            <button disabled={couponsPage === 1} onClick={() => { setCouponsPage(p => p - 1); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                            <button disabled={couponsPage === totalPages} onClick={() => { setCouponsPage(p => p + 1); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              );
            })()}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminCoupons;
