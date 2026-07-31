const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_modal_header = `              {/* Form Modal for Creating/Editing Category */}
              {showCategoryForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                    <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-4">
                      <h3 className="text-base font-black text-[#002b5c]">
                        {editingCategory ? 'Editar Categoria' : 'Nova Categoria'}
                      </h3>
                      <button 
                        onClick={() => {
                          setShowCategoryForm(false);
                          setEditingCategory(null);
                        }} 
                        className="text-slate-400 hover:text-red-500 p-1"
                      >
                        <X size={18} />
                      </button>
                    </div>`;

const new_modal_header = `              {/* Form Modal for Creating/Editing Category */}
              {showCategoryForm && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#002b5c] text-white flex items-center justify-center shadow-md shadow-[#002b5c]/10">
                          <LayoutList size={18} />
                        </div>
                        <div>
                          <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">
                            {editingCategory ? 'Editar Categoria' : 'Cadastrar Nova Categoria'}
                          </h3>
                          <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">
                            Divisões, linhas e ordenação do catálogo
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={\`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest \${newCategoryIsEnabled ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400'}\`}>
                          {newCategoryIsEnabled ? 'Categoria Ativa' : 'Categoria Inativa'}
                        </span>
                        <button
                          onClick={() => {
                            setShowCategoryForm(false);
                            setEditingCategory(null);
                          }}
                          className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-red-500 rounded-xl hover:bg-slate-50 hover:shadow-sm transition-all"
                        >
                          <X size={18} />
                        </button>
                      </div>
                    </div>`;

if (content.includes(old_modal_header)) {
  content = content.replace(old_modal_header, new_modal_header);
  console.log("Category modal header successfully replaced.");
} else {
  console.log("Exact match failed, doing secondary replace on header.");
}

// Save back
if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully modernized categories form header layout.");
