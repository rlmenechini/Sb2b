const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Add showCouponFilters state
const old_states = `  const [showProductFilters, setShowProductFilters] = useState(false);
  const [showCommissionFilters, setShowCommissionFilters] = useState(false);`;

const new_states = `  const [showProductFilters, setShowProductFilters] = useState(false);
  const [showCommissionFilters, setShowCommissionFilters] = useState(false);
  const [showCouponFilters, setShowCouponFilters] = useState(false);`;

// 2. Locate activeTab === 'coupons' and update it to have the header and collapsible filters
const old_coupons_section = `          {activeTab === 'coupons' && (
            <div className="space-y-3">
              <div className="flex justify-between items-center gap-3 bg-white px-4 py-3 rounded-2xl border border-slate-100 shadow-sm">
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
                  className="bg-[#2d3748] text-white px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:brightness-110 transition-all shadow whitespace-nowrap"
                >
                  <Ticket size={15} /> Novo Cupom
                </button>
              </div>`;

const new_coupons_section = `          {activeTab === 'coupons' && (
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
                    className={\`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all \${showCouponFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}\`}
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
              )}`;

let modified = 0;

if (content.includes(old_states)) {
  content = content.replace(old_states, new_states);
  console.log("State variables updated.");
  modified++;
} else {
  console.log("Could not find states block.");
}

if (content.includes(old_coupons_section)) {
  content = content.replace(old_coupons_section, new_coupons_section);
  console.log("Coupons header & filters updated.");
  modified++;
} else {
  console.log("Could not find coupons section start block.");
}

if (modified === 2) {
  if (hasCrlf) {
    content = content.replace(/\n/g, '\r\n');
  }
  fs.writeFileSync(filePath, content, 'utf-8');
  console.log("Successfully updated AdminView.tsx with collapsible coupons filters!");
} else {
  console.log("Failed to apply all replacements.");
}
