const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\DashboardView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_modal = `      {showWithdrawalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-50 p-8 pb-6">
              <h3 className="text-xl font-black text-[#002b5c] italic">Solicitar Saque</h3>
              <button 
                onClick={() => {
                  setShowWithdrawalModal(false);
                  setWithdrawalDeclarations({ commissions: false, taxes: false, noEmployment: false });
                }} 
                className="text-slate-400 hover:text-red-500 p-2"
              >
                <X size={24} />
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="flex-1 overflow-y-auto p-10 space-y-8 scrollbar-hide">
              <div className="text-center">
                <p className="text-[10px] font-black text-slate-400 tracking-widest">Saldo Disponível para Saque</p>
                <h4 className="text-5xl font-black text-[#002b5c] tracking-tighter italic">R$ {formatCurrency(stats.availableBalance)}</h4>
                {stats.availableBalance < MINIMUM_WITHDRAWAL && (
                  <p className="text-[10px] font-black text-red-500 mt-4 flex items-center justify-center gap-1"><AlertCircle size={12} /> Mínimo p/ saque: R$ {formatCurrency(MINIMUM_WITHDRAWAL)}</p>
                )}
              </div>
              <div className="bg-slate-50 p-6 rounded-3xl border border-slate-100 space-y-6">
                <div className="space-y-4">
                  <p className="text-[10px] font-black text-slate-400 tracking-widest flex items-center gap-2"><DollarSign size={14} /> Valor do Saque (R$)</p>
                  <div className="relative">
                    <input
                      type="text"
                      value={withdrawalAmountStr}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\\D/g, '');
                        if (!val) {
                          setWithdrawalAmountStr('');
                          setWithdrawalAmount(0);
                          return;
                        }
                        const cents = parseInt(val);
                        const amount = cents / 100;
                        setWithdrawalAmount(amount);
                        setWithdrawalAmountStr(formatCurrency(amount));
                      }}
                      className="w-full bg-white px-6 py-4 rounded-2xl font-black text-2xl text-[#002b5c] outline-none border-2 border-slate-100 focus:border-[#002b5c] transition-all"
                      placeholder="0,00"
                    />
                    {withdrawalAmount > stats.availableBalance && (
                      <p className="text-[10px] font-black text-red-500 mt-2">O valor excede seu saldo disponível</p>
                    )}
                    {withdrawalAmount > 0 && withdrawalAmount < MINIMUM_WITHDRAWAL && (
                      <p className="text-[10px] font-black text-amber-500 mt-2">O valor mínimo é R$ {formatCurrency(MINIMUM_WITHDRAWAL)}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200/60">
                  <p className="text-[10px] font-black text-slate-400 tracking-widest flex items-center gap-2"><Landmark size={14} /> Destino PIX</p>
                  <p className="text-lg font-black text-[#002b5c] truncate">{user.bankAccount?.pixKey || 'Chave PIX não cadastrada'}</p>
                </div>
              </div>
              <div className="space-y-4 pt-4 border-t border-slate-100">
                {(() => {
                  const isCNPJ = user.cpf?.replace(/\\D/g, '').length === 14;
                  const limitAmount = rules?.WITHDRAWAL_LIMIT || 3000;
                  const totalWithCurrent = stats.withdrawalTotalThisMonth + withdrawalAmount;
                  const limitExceeded = totalWithCurrent > limitAmount;
                  const needsInvoice = isCNPJ || limitExceeded;

                  return (
                    <>
                      {limitExceeded && !isCNPJ && (
                        <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
                          <AlertCircle className="text-amber-500 shrink-0" size={20} />
                          <div>
                            <p className="text-[11px] font-black text-amber-700 uppercase leading-tight">Limite Mensal Excedido (R$ {formatCurrency(limitAmount)})</p>
                            <p className="text-[10px] text-amber-600 font-medium leading-tight mt-1">O valor solicitado ultrapassa o limite mensal para saques sem nota fiscal. Para continuar, anexe a nota fiscal correspondente.</p>
                          </div>
                        </div>
                      )}

                      {needsInvoice && (
                        <div className="space-y-3">
                          <p className="text-[10px] font-black text-slate-400 tracking-widest block ml-1">Anexar Nota Fiscal * (PDF, JPG)</p>
                          <div className="relative group">
                            <input
                              type="file"
                              accept="application/pdf,image/jpeg,image/jpg"
                              onChange={e => setInvoiceFile(e.target.files?.[0] || null)}
                              className="hidden"
                              id="invoice_upload"
                            />
                            <label
                              htmlFor="invoice_upload"
                              className={\`w-full flex items-center gap-4 p-5 rounded-2xl border-2 border-dashed transition-all cursor-pointer \${invoiceFile ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100 hover:border-slate-300'}\`}
                            >
                              <div className={\`w-10 h-10 rounded-xl flex items-center justify-center \${invoiceFile ? 'bg-emerald-100' : 'bg-slate-200'}\`}>
                                <Upload size={20} />
                              </div>
                              <div className="flex-1 text-left">
                                <p className="text-xs font-black uppercase truncate">{invoiceFile ? invoiceFile.name : 'Selecionar Arquivo'}</p>
                                <p className="text-[9px] font-bold opacity-60 uppercase">{invoiceFile ? \`\${(invoiceFile.size / 1024 / 1024).toFixed(2)} MB\` : 'Clique para buscar ou arraste aqui'}</p>
                              </div>
                              {invoiceFile && <CheckCircle size={20} />}
                            </label>
                          </div>
                        </div>
                      )}

                      {!isCNPJ && (
                        <div className="space-y-4">
                          <p className="text-[10px] font-black text-slate-400 tracking-widest mb-2 text-left">Declarações Obrigatórias</p>
                          
                          <label className="flex items-start gap-4 p-4 border border-slate-100 rounded-2xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input 
                              type="checkbox" 
                              checked={withdrawalDeclarations.commissions}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, commissions: e.target.checked }))}
                              className="mt-1 w-4 h-4 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[10px] font-medium text-slate-600 leading-tight">
                              Declaro que os valores solicitados referem-se às comissões geradas por minha atuação como afiliada da ONBIO.
                            </span>
                          </label>

                          <label className="flex items-start gap-4 p-4 border border-slate-100 rounded-2xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input 
                              type="checkbox" 
                              checked={withdrawalDeclarations.taxes}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, taxes: e.target.checked }))}
                              className="mt-1 w-4 h-4 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[10px] font-medium text-slate-600 leading-tight">
                              Declaro que estou ciente de que sou responsável pela declaração e recolhimento de eventuais tributos sobre os valores recebidos, isentando a ONBIO de qualquer responsabilidade.
                            </span>
                          </label>

                          <label className="flex items-start gap-4 p-4 border border-slate-100 rounded-2xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input 
                              type="checkbox" 
                              checked={withdrawalDeclarations.noEmployment}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, noEmployment: e.target.checked }))}
                              className="mt-1 w-4 h-4 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[10px] font-medium text-slate-600 leading-tight">
                              Declaro que não possuo vínculo empregatício, societário ou de representação com a ONBIO, tratando-se de relação autônoma de afiliada.
                            </span>
                          </label>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Modal Footer - Fixed */}
            <div className="p-8 pt-0 flex gap-4 bg-white border-t border-slate-50 mt-auto">
              <button 
                onClick={() => {
                  setShowWithdrawalModal(false);
                  setWithdrawalDeclarations({ commissions: false, taxes: false, noEmployment: false });
                }} 
                className="flex-1 py-4 text-slate-400 font-black text-[10px] hover:text-slate-600 transition-colors"
              >
                Cancelar
              </button>
              <button
                disabled={
                  stats.availableBalance < MINIMUM_WITHDRAWAL || 
                  withdrawalAmount < MINIMUM_WITHDRAWAL || 
                  withdrawalAmount > stats.availableBalance ||
                  !user.bankAccount?.pixKey || 
                  isProcessingWithdrawal ||
                  (user.cpf?.replace(/\\D/g, '').length === 11 && 
                    !(withdrawalDeclarations.commissions && withdrawalDeclarations.taxes && withdrawalDeclarations.noEmployment)) ||
                  ((user.cpf?.replace(/\\D/g, '').length === 14 || (stats.withdrawalTotalThisMonth + withdrawalAmount > (rules?.WITHDRAWAL_LIMIT || 3000))) && !invoiceFile)
                }
                onClick={handleWithdrawalRequestInternal}
                className="flex-[2] bg-[#002b5c] hover:brightness-110 disabled:opacity-50 text-white py-4 rounded-2xl font-black text-[10px] shadow-xl transition-all"
              >
                {isProcessingWithdrawal ? 'Enviando Pedido...' : 'Confirmar Saque'}
              </button>
            </div>
          </div>
        </div>
      )}`;

// We replace the modal content to match a clean and compacted format: max-w-md, smaller texts and paddings, rounded-3xl, etc.
const new_modal = `      {showWithdrawalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-4">
              <h3 className="text-base font-black text-[#002b5c]">Solicitar Saque</h3>
              <button 
                onClick={() => {
                  setShowWithdrawalModal(false);
                  setWithdrawalDeclarations({ commissions: false, taxes: false, noEmployment: false });
                }} 
                className="text-slate-400 hover:text-red-500 p-1"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body - Scrollable */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4 scrollbar-hide">
              <div className="text-center">
                <p className="text-[9px] font-black text-slate-400 tracking-widest">Saldo Disponível para Saque</p>
                <h4 className="text-3xl font-black text-[#002b5c] tracking-tighter italic">R$ {formatCurrency(stats.availableBalance)}</h4>
                {stats.availableBalance < MINIMUM_WITHDRAWAL && (
                  <p className="text-[9px] font-bold text-red-500 mt-2 flex items-center justify-center gap-1"><AlertCircle size={10} /> Mínimo p/ saque: R$ {formatCurrency(MINIMUM_WITHDRAWAL)}</p>
                )}
              </div>
              <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-4">
                <div className="space-y-2">
                  <p className="text-[9px] font-black text-slate-400 tracking-widest flex items-center gap-1.5"><DollarSign size={12} /> Valor do Saque (R$)</p>
                  <div className="relative">
                    <input
                      type="text"
                      value={withdrawalAmountStr}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\\D/g, '');
                        if (!val) {
                          setWithdrawalAmountStr('');
                          setWithdrawalAmount(0);
                          return;
                        }
                        const cents = parseInt(val);
                        const amount = cents / 100;
                        setWithdrawalAmount(amount);
                        setWithdrawalAmountStr(formatCurrency(amount));
                      }}
                      className="w-full bg-white px-4 py-2.5 rounded-xl font-black text-lg text-[#002b5c] outline-none border border-slate-200 focus:border-[#002b5c] transition-all"
                      placeholder="0,00"
                    />
                    {withdrawalAmount > stats.availableBalance && (
                      <p className="text-[9px] font-black text-red-500 mt-1.5">O valor excede seu saldo disponível</p>
                    )}
                    {withdrawalAmount > 0 && withdrawalAmount < MINIMUM_WITHDRAWAL && (
                      <p className="text-[9px] font-black text-amber-500 mt-1.5">O valor mínimo é R$ {formatCurrency(MINIMUM_WITHDRAWAL)}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1 pt-1.5 border-t border-slate-200/40">
                  <p className="text-[9px] font-black text-slate-400 tracking-widest flex items-center gap-1.5"><Landmark size={12} /> Destino PIX</p>
                  <p className="text-sm font-black text-[#002b5c] truncate">{user.bankAccount?.pixKey || 'Chave PIX não cadastrada'}</p>
                </div>
              </div>
              <div className="space-y-3 pt-3 border-t border-slate-100">
                {(() => {
                  const isCNPJ = user.cpf?.replace(/\\D/g, '').length === 14;
                  const limitAmount = rules?.WITHDRAWAL_LIMIT || 3000;
                  const totalWithCurrent = stats.withdrawalTotalThisMonth + withdrawalAmount;
                  const limitExceeded = totalWithCurrent > limitAmount;
                  const needsInvoice = isCNPJ || limitExceeded;

                  return (
                    <>
                      {limitExceeded && !isCNPJ && (
                        <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl flex items-start gap-2 animate-in fade-in slide-in-from-top-2">
                          <AlertCircle className="text-amber-500 shrink-0 mt-0.5" size={16} />
                          <div>
                            <p className="text-[10px] font-black text-amber-700 uppercase leading-tight">Limite Mensal Excedido (R$ {formatCurrency(limitAmount)})</p>
                            <p className="text-[9px] text-amber-600 font-medium leading-tight mt-0.5">O valor solicitado ultrapassa o limite mensal para saques sem nota fiscal. Para continuar, anexe a nota fiscal correspondente.</p>
                          </div>
                        </div>
                      )}

                      {needsInvoice && (
                        <div className="space-y-2">
                          <p className="text-[9px] font-black text-slate-400 tracking-widest block ml-0.5">Anexar Nota Fiscal * (PDF, JPG)</p>
                          <div className="relative group">
                            <input
                              type="file"
                              accept="application/pdf,image/jpeg,image/jpg"
                              onChange={e => setInvoiceFile(e.target.files?.[0] || null)}
                              className="hidden"
                              id="invoice_upload"
                            />
                            <label
                              htmlFor="invoice_upload"
                              className={\`w-full flex items-center gap-3 p-3 rounded-xl border-2 border-dashed transition-all cursor-pointer \${invoiceFile ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-400 hover:bg-slate-100 hover:border-slate-300'}\`}
                            >
                              <div className={\`w-8 h-8 rounded-lg flex items-center justify-center \${invoiceFile ? 'bg-emerald-100' : 'bg-slate-200'}\`}>
                                <Upload size={16} />
                              </div>
                              <div className="flex-1 text-left">
                                <p className="text-xs font-black uppercase truncate">{invoiceFile ? invoiceFile.name : 'Selecionar Arquivo'}</p>
                                <p className="text-[9px] font-bold opacity-60 uppercase">{invoiceFile ? \`\${(invoiceFile.size / 1024 / 1024).toFixed(2)} MB\` : 'Clique para buscar ou arraste aqui'}</p>
                              </div>
                              {invoiceFile && <CheckCircle size={16} />}
                            </label>
                          </div>
                        </div>
                      )}

                      {!isCNPJ && (
                        <div className="space-y-2">
                          <p className="text-[9px] font-black text-slate-400 tracking-widest block text-left">Declarações Obrigatórias</p>
                          
                          <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input 
                              type="checkbox" 
                              checked={withdrawalDeclarations.commissions}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, commissions: e.target.checked }))}
                              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[9px] font-medium text-slate-600 leading-tight">
                              Declaro que os valores solicitados referem-se às comissões geradas por minha atuação como afiliada da ONBIO.
                            </span>
                          </label>

                          <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input 
                              type="checkbox" 
                              checked={withdrawalDeclarations.taxes}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, taxes: e.target.checked }))}
                              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[9px] font-medium text-slate-600 leading-tight">
                              Declaro que estou ciente de que sou responsável pela declaração e recolhimento de eventuais tributos sobre os valores recebidos, isentando a ONBIO de qualquer responsabilidade.
                            </span>
                          </label>

                          <label className="flex items-start gap-3 p-2.5 border border-slate-100 rounded-xl cursor-pointer hover:bg-slate-50 transition-colors group text-left">
                            <input 
                              type="checkbox" 
                              checked={withdrawalDeclarations.noEmployment}
                              onChange={e => setWithdrawalDeclarations(prev => ({ ...prev, noEmployment: e.target.checked }))}
                              className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 text-[#002b5c] focus:ring-[#002b5c]"
                            />
                            <span className="text-[9px] font-medium text-slate-600 leading-tight">
                              Declaro que não possuo vínculo empregatício, societário ou de representação com a ONBIO, tratando-se de relação autônoma de afiliada.
                            </span>
                          </label>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Modal Footer - Fixed */}
            <div className="p-5 flex gap-3 bg-white border-t border-slate-100 mt-auto">
              <button 
                onClick={() => {
                  setShowWithdrawalModal(false);
                  setWithdrawalDeclarations({ commissions: false, taxes: false, noEmployment: false });
                }} 
                className="flex-1 h-9 rounded-xl text-slate-400 font-black text-[10px] hover:text-slate-600 transition-colors uppercase tracking-widest border border-slate-200 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                disabled={
                  stats.availableBalance < MINIMUM_WITHDRAWAL || 
                  withdrawalAmount < MINIMUM_WITHDRAWAL || 
                  withdrawalAmount > stats.availableBalance ||
                  !user.bankAccount?.pixKey || 
                  isProcessingWithdrawal ||
                  (user.cpf?.replace(/\\D/g, '').length === 11 && 
                    !(withdrawalDeclarations.commissions && withdrawalDeclarations.taxes && withdrawalDeclarations.noEmployment)) ||
                  ((user.cpf?.replace(/\\D/g, '').length === 14 || (stats.withdrawalTotalThisMonth + withdrawalAmount > (rules?.WITHDRAWAL_LIMIT || 3000))) && !invoiceFile)
                }
                onClick={handleWithdrawalRequestInternal}
                className="flex-[2] h-9 bg-[#002b5c] hover:brightness-110 disabled:opacity-50 text-white rounded-xl font-black text-[10px] shadow-lg transition-all uppercase tracking-widest"
              >
                {isProcessingWithdrawal ? 'Enviando...' : 'Confirmar Saque'}
              </button>
            </div>
          </div>
        </div>
      )}`;

// Escape special characters in regex and perform match
const escapedOldModal = old_modal
  .replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')
  .replace(/\s+/g, '\\s+');

const regex = new RegExp(escapedOldModal);

if (regex.test(content)) {
  content = content.replace(regex, new_modal);
  console.log("Successfully replaced showWithdrawalModal markup using regular expression.");
} else {
  // Let's do a direct replace if no special match
  console.log("Exact match failed, doing direct replacement.");
  content = content.replace(old_modal, new_modal);
}

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Modal compacted and modernized successfully.");
