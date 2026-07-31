const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// Target the entire form inside showCouponForm
const old_form = `                    <form onSubmit={handleCouponSubmit} className="p-5 space-y-3">

                      {/* Código */}
                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Código</label>
                        <input
                          required
                          placeholder="EX: VERÃO20"
                          value={couponForm.code}
                          onChange={e => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                          className="w-full bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-lg text-sm font-bold uppercase outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                        />
                      </div>

                      {/* Tipo + Valor */}
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Tipo</label>
                          <select
                            value={couponForm.type}
                            onChange={e => setCouponForm({ ...couponForm, type: e.target.value as any })}
                            className="w-full bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-lg text-sm font-bold appearance-none cursor-pointer outline-none focus:border-[#2d3748] transition-all"
                          >
                            <option value="PERCENT">% Porcentagem</option>
                            <option value="FIXED">R$ Fixo</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Valor</label>
                          <input
                            required
                            type="number"
                            step="0.01"
                            placeholder="Valor"
                            value={couponForm.value}
                            onChange={e => setCouponForm({ ...couponForm, value: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-lg text-sm font-bold outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                          />
                        </div>
                      </div>

                      {/* Valor Mínimo */}
                      <div className="space-y-1">
                        <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest ml-0.5">Valor Mínimo do Pedido <span className="normal-case text-slate-300">(opcional)</span></label>
                        <input
                          type="number"
                          step="0.01"
                          placeholder="R$ 0,00"
                          value={couponForm.minOrderValue}
                          onChange={e => setCouponForm({ ...couponForm, minOrderValue: e.target.value })}
                          className="w-full bg-slate-50 border border-slate-200 px-3 py-2.5 rounded-lg text-sm font-bold outline-none focus:border-[#2d3748] focus:bg-white transition-all"
                        />
                      </div>

                      {/* Vigência */}
                      <div className="rounded-lg border border-slate-200 overflow-hidden">
                        <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200">
                          <span className="text-[9px] font-black uppercase text-slate-400 tracking-widest">Vigência <span className="normal-case text-slate-300">(opcional)</span></span>
                        </div>
                        <div className="p-3 grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label className="text-[9px] font-semibold text-slate-400 ml-0.5">Data início</label>
                            <input
                              type="date"
                              value={couponForm.startDate}
                              onChange={e => setCouponForm({ ...couponForm, startDate: e.target.value })}
                              className="w-full bg-white border border-slate-200 px-2.5 py-2 rounded-lg text-xs font-medium outline-none focus:border-[#2d3748] transition-all"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-semibold text-slate-400 ml-0.5">Hora início</label>
                            <input
                              type="time"
                              value={couponForm.startTime}
                              onChange={e => setCouponForm({ ...couponForm, startTime: e.target.value })}
                              className="w-full bg-white border border-slate-200 px-2.5 py-2 rounded-lg text-xs font-medium outline-none focus:border-[#2d3748] transition-all"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-semibold text-slate-400 ml-0.5">Data limite</label>
                            <input
                              type="date"
                              value={couponForm.endDate || couponForm.expiryDate}
                              onChange={e => setCouponForm({ ...couponForm, endDate: e.target.value, expiryDate: e.target.value })}
                              className="w-full bg-white border border-slate-200 px-2.5 py-2 rounded-lg text-xs font-medium outline-none focus:border-[#2d3748] transition-all"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[9px] font-semibold text-slate-400 ml-0.5">Hora limite</label>
                            <input
                              type="time"
                              value={couponForm.endTime}
                              onChange={e => setCouponForm({ ...couponForm, endTime: e.target.value })}
                              className="w-full bg-white border border-slate-200 px-2.5 py-2 rounded-lg text-xs font-medium outline-none focus:border-[#2d3748] transition-all"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Toggles */}
                      <div className="space-y-2">
                        {[
                          {
                            key: 'isSingleUse',
                            label: 'Uso Único',
                            desc: 'Inativado após o primeiro uso',
                            checked: couponForm.isSingleUse,
                            onChange: (v: boolean) => setCouponForm({ ...couponForm, isSingleUse: v }),
                          },
                          {
                            key: 'isActive',
                            label: 'Cupom Ativo',
                            desc: 'Habilitar para uso imediato',
                            checked: couponForm.isActive,
                            onChange: (v: boolean) => setCouponForm({ ...couponForm, isActive: v }),
                          },
                          {
                            key: 'isFreeShipping',
                            label: 'Frete Grátis / Retirada',
                            desc: 'Zera frete e sem etiqueta no SuperFrete',
                            checked: couponForm.isFreeShipping,
                            onChange: (v: boolean) => setCouponForm({ ...couponForm, isFreeShipping: v }),
                          },
                        ].map(item => (
                          <label key={item.key} className="flex items-center justify-between gap-3 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer hover:border-slate-300 transition-all group">
                            <div>
                              <p className="text-xs font-bold text-slate-700">{item.label}</p>
                              <p className="text-[10px] text-slate-400">{item.desc}</p>
                            </div>
                            <div
                              onClick={() => item.onChange(!item.checked)}
                              className={\`relative w-10 h-5.5 rounded-full transition-colors flex-shrink-0 cursor-pointer \${item.checked ? 'bg-[#2d3748]' : 'bg-slate-200'}\`}
                              style={{ width: 40, height: 22 }}
                            >
                              <span
                                className={\`absolute top-0.5 left-0.5 w-[18px] h-[18px] bg-white rounded-full shadow transition-transform \${item.checked ? 'translate-x-[18px]' : 'translate-x-0'}\`}
                              />
                            </div>
                          </label>
                        ))}
                      </div>`;

const new_form = `                    <form onSubmit={handleCouponSubmit} className="p-4 space-y-2.5">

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
                              className={\`relative w-8 h-4.5 rounded-full transition-colors flex-shrink-0 cursor-pointer \${item.checked ? 'bg-[#2d3748]' : 'bg-slate-200'}\`}
                              style={{ width: 32, height: 18 }}
                            >
                              <span
                                className={\`absolute top-0.5 left-0.5 w-[14px] h-[14px] bg-white rounded-full shadow transition-transform \${item.checked ? 'translate-x-[14px]' : 'translate-x-0'}\`}
                              />
                            </div>
                          </label>
                        ))}
                      </div>`;

let modified = 0;

if (content.includes(old_form)) {
  content = content.replace(old_form, new_form);
  console.log("Coupon form layout compacted and grid organized.");
  modified++;
} else {
  console.log("Could not find old coupon form block.");
}

if (modified === 1) {
  if (hasCrlf) {
    content = content.replace(/\n/g, '\r\n');
  }
  fs.writeFileSync(filePath, content, 'utf-8');
  console.log("Successfully updated AdminView.tsx with compact coupon form!");
} else {
  console.log("Failed to apply all replacements.");
}
