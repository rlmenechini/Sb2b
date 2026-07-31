const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// Locate showAddProduct block starting from line 4352
const old_modal_wrapper_start = `              {showAddProduct && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-6xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">`;

const new_modal_wrapper_start = `              {showAddProduct && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-6xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
                    <form onSubmit={handleProductSubmit} className="flex flex-col flex-1 min-h-0">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">`;

// Replace form tag opening from scrollable body to container wrapper
const old_form_tag_opening = `                    <form onSubmit={handleProductSubmit} className="flex-1 overflow-y-auto bg-slate-50/70 p-4 md:p-5 space-y-3">`;
const new_form_tag_opening = `                    <div className="flex-1 overflow-y-auto bg-slate-50/70 p-4 md:p-5 space-y-3">`;

// Replace form tag closing
const old_form_tag_closing = `                    </form>
                    <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex gap-3 justify-between items-center"><button type="button" onClick={() => { setShowAddProduct(false); setProductFormTab('info'); }} className="px-5 py-2.5 text-slate-400 font-black uppercase text-[10px] hover:text-red-500 transition-colors">Descartar</button><div className="flex gap-3">{productFormTab !== 'info' && <button type="button" onClick={() => setProductFormTab(productFormTab === 'tech' ? 'info' : 'sizes' ? 'tech' : 'info')} className="px-5 py-2.5 bg-white border border-slate-200 rounded-xl font-black uppercase text-[10px] hover:bg-slate-50 transition-all">Voltar</button>}{productFormTab !== 'sizes' ? <button type="button" onClick={() => setProductFormTab(productFormTab === 'info' ? 'tech' : 'sizes')} className="px-5 py-2.5 bg-[#002b5c] text-white rounded-xl font-black uppercase text-[10px] shadow hover:brightness-110 transition-all">Próximo</button> : <button type="submit" className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-black uppercase text-[10px] tracking-widest shadow hover:brightness-110 transition-all active:scale-95">{editingProduct ? 'Salvar' : 'Concluir'}</button>}</div></div>`;

const new_form_tag_closing = `                    </div>
                    <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex gap-3 justify-between items-center"><button type="button" onClick={() => { setShowAddProduct(false); setProductFormTab('info'); }} className="px-5 py-2.5 text-slate-400 font-black uppercase text-[10px] hover:text-red-500 transition-colors">Descartar</button><div className="flex gap-3">{productFormTab !== 'info' && <button type="button" onClick={() => setProductFormTab(productFormTab === 'tech' ? 'info' : 'sizes' ? 'tech' : 'info')} className="px-5 py-2.5 bg-white border border-slate-200 rounded-xl font-black uppercase text-[10px] hover:bg-slate-50 transition-all">Voltar</button>}{productFormTab !== 'sizes' ? <button type="button" onClick={() => setProductFormTab(productFormTab === 'info' ? 'tech' : 'sizes')} className="px-5 py-2.5 bg-[#002b5c] text-white rounded-xl font-black uppercase text-[10px] shadow hover:brightness-110 transition-all">Próximo</button> : <button type="submit" className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-black uppercase text-[10px] tracking-widest shadow hover:brightness-110 transition-all active:scale-95">{editingProduct ? 'Salvar' : 'Concluir'}</button>}</div></div>
                    </form>`;

if (content.includes(old_modal_wrapper_start)) {
  content = content.replace(old_modal_wrapper_start, new_modal_wrapper_start);
  console.log("Updated modal wrapper start.");
}

if (content.includes(old_form_tag_opening)) {
  content = content.replace(old_form_tag_opening, new_form_tag_opening);
  console.log("Updated form tag opening.");
}

if (content.includes(old_form_tag_closing)) {
  content = content.replace(old_form_tag_closing, new_form_tag_closing);
  console.log("Updated form tag closing.");
}

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Modal layout form tag successfully rearranged.");
