const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\views\\AdminView.tsx");

let content = fs.readFileSync(filePath, 'utf-8');

// Normalize line endings to LF for matching
const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Declare state for showCategoryForm
const old_state_block = `  const [editingCategory, setEditingCategory] = useState<Category | null>(null);`;
const new_state_block = `  const [editingCategory, setEditingCategory] = useState<Category | null>(null);\n  const [showCategoryForm, setShowCategoryForm] = useState(false);`;

if (content.includes(old_state_block)) {
  content = content.replace(old_state_block, new_state_block);
  console.log("Added showCategoryForm state.");
}

// 2. Add setShowCategoryForm(false) to handleAddCategory
const old_handle_add_category_end = `    setNewCategorySubCategories([]);
    setNewCategoryVideos([]);
    setEditingCategory(null);
    alert(editingCategory ? 'Categoria atualizada!' : 'Categoria adicionada com sucesso!');`;

const new_handle_add_category_end = `    setNewCategorySubCategories([]);
    setNewCategoryVideos([]);
    setEditingCategory(null);
    setShowCategoryForm(false);
    alert(editingCategory ? 'Categoria atualizada!' : 'Categoria adicionada com sucesso!');`;

if (content.includes(old_handle_add_category_end)) {
  content = content.replace(old_handle_add_category_end, new_handle_add_category_end);
  console.log("Updated handleAddCategory function.");
}

// 3. Update section header to include "+ Nova Categoria" button
const old_section_pattern = `              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Categorias</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de divisões, linhas e ordenação do catálogo</p>
                </div>
              </div>`;

const new_section_header = `              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Categorias</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de divisões, linhas e ordenação do catálogo</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingCategory(null);
                    setNewCategoryName('');
                    setNewCategoryDesc('');
                    setNewCategoryDiscount('0');
                    setNewCategoryOrder('0');
                    setNewCategoryIsFeatured(false);
                    setNewCategoryIsEnabled(true);
                    setNewCategoryBannerUrl('');
                    setNewCategoryBannerUrlMobile('');
                    setNewCategoryInfoImageUrl('');
                    setNewCategoryInfoImageUrlMobile('');
                    setNewCategorySubCategories([]);
                    setNewCategoryVideos([]);
                    setShowCategoryForm(true);
                  }}
                  className="px-4 py-2 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 hover:brightness-110 transition-all shadow-md"
                >
                  <Plus size={14} /> Nova Categoria
                </button>
              </div>`;

if (content.includes(old_section_pattern)) {
  content = content.replace(old_section_pattern, new_section_header);
  console.log("Replaced header to include Nova Categoria button.");
}

// 4. Locate and replace the category grid & list with full-width list table and modal form
const grid_start_token = `              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white p-3 rounded-xl border border-slate-100 shadow-sm space-y-3">`;

const grid_end_token = `                  </div>
                ))}
              </div>
            </div>`;

const start_idx = content.indexOf(grid_start_token);
const end_idx = content.indexOf(grid_end_token, start_idx);

if (start_idx !== -1 && end_idx !== -1) {
  const actual_end_idx = end_idx + grid_end_token.length;

  const new_grid_layout = `              <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-2.5">Categoria</th>
                        <th className="px-4 py-2.5">Desconto</th>
                        <th className="px-4 py-2.5">Destaque</th>
                        <th className="px-4 py-2.5">Subcategorias</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Ação</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {categories.map(cat => (
                        <tr key={cat.id} className="hover:bg-slate-50 group">
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-blue-50 text-[#002b5c] rounded-xl flex items-center justify-center shrink-0">
                                <Droplets size={20} />
                              </div>
                              <div>
                                <p className="font-black text-slate-900 italic">{cat.name}</p>
                                <p className="text-[9px] text-slate-400 font-mono">#{cat.id.toUpperCase()}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            {cat.affiliateDiscountPercentage !== undefined && cat.affiliateDiscountPercentage > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-600 text-[9px] font-black uppercase">
                                {(cat.affiliateDiscountPercentage * 100).toFixed(0)}%
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-bold">---</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            {cat.isFeatured ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-600 text-[8px] font-black uppercase tracking-widest border border-amber-100">
                                <Star size={8} fill="currentColor" /> Ordem #{cat.featuredOrder || 0}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-bold">Não</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            {cat.subCategories && cat.subCategories.length > 0 ? (
                              <div className="flex flex-wrap gap-1 max-w-[200px]">
                                {cat.subCategories.map(sc => (
                                  <span key={sc.id} className="px-1.5 py-0.5 bg-slate-100 text-slate-600 text-[8px] font-bold rounded-full">
                                    {sc.name}
                                  </span>
                                ))}
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400 font-medium">Nenhuma</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className={\`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[8px] font-black uppercase tracking-widest border \${cat.is_enabled !== false ? 'bg-emerald-50 text-emerald-600 border-emerald-100' : 'bg-slate-50 text-slate-400 border-slate-100'}\`}>
                              {cat.is_enabled !== false ? 'Ativo' : 'Inativo'}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="flex gap-2 justify-end">
                              <button
                                onClick={() => {
                                  setEditingCategory(cat);
                                  setNewCategoryName(cat.name);
                                  setNewCategoryDesc(cat.description || '');
                                  setNewCategoryDiscount(((cat.affiliateDiscountPercentage || 0) * 100).toString());
                                  setNewCategoryOrder((cat.featuredOrder || 0).toString());
                                  setNewCategoryIsFeatured(cat.isFeatured || false);
                                  setNewCategoryIsEnabled(cat.is_enabled !== false);
                                  setNewCategoryBannerUrl(cat.bannerUrl || '');
                                  setNewCategoryBannerUrlMobile(cat.bannerUrlMobile || '');
                                  setNewCategoryInfoImageUrl(cat.infoImageUrl || '');
                                  setNewCategoryInfoImageUrlMobile(cat.infoImageUrlMobile || '');
                                  setNewCategorySubCategories(cat.subCategories || []);
                                  setNewCategoryVideos(cat.videos || []);
                                  setShowCategoryForm(true);
                                }}
                                className="p-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors"
                              >
                                <Edit size={12} />
                              </button>
                              <button
                                onClick={() => handleDeleteCategory(cat.id)}
                                className="p-1.5 bg-red-50 text-red-500 rounded-lg hover:bg-red-100 transition-colors"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Form Modal for Creating/Editing Category */}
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
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-4 scrollbar-hide">
                      <form onSubmit={handleAddCategory} className="space-y-4">
                        <div>
                          <label className="text-[9px] font-black uppercase text-slate-400 block mb-1.5 ml-1">Nome</label>
                          <input required value={newCategoryName} onChange={e => setNewCategoryName(e.target.value)} className="w-full bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                          <div className="col-span-1">
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1.5 ml-1">Desconto (%)</label>
                            <input
                              type="text"
                              value={newCategoryDiscount}
                              onChange={e => setNewCategoryDiscount(e.target.value)}
                              placeholder="0"
                              className="w-full bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                            />
                          </div>
                          <div className="col-span-1">
                            <label className="text-[9px] font-black uppercase text-slate-400 block mb-1.5 ml-1">Ordem Home</label>
                            <input
                              type="number"
                              value={newCategoryOrder}
                              onChange={e => setNewCategoryOrder(e.target.value)}
                              placeholder="0"
                              className="w-full bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all"
                            />
                          </div>
                          <div className="col-span-1 flex flex-col gap-2 pt-2">
                            <label className="flex items-center gap-2 cursor-pointer group">
                              <div className="relative shrink-0">
                                <input
                                  type="checkbox"
                                  className="sr-only peer"
                                  checked={newCategoryIsEnabled}
                                  onChange={e => setNewCategoryIsEnabled(e.target.checked)}
                                />
                                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div>
                              </div>
                              <span className="text-[8px] font-black uppercase text-slate-400 group-hover:text-[#002b5c] transition-colors leading-none">Categoria Ativa</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer group">
                              <div className="relative shrink-0">
                                <input
                                  type="checkbox"
                                  className="sr-only peer"
                                  checked={newCategoryIsFeatured}
                                  onChange={e => setNewCategoryIsFeatured(e.target.checked)}
                                />
                                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div>
                              </div>
                              <span className="text-[8px] font-black uppercase text-slate-400 group-hover:text-[#002b5c] transition-colors leading-none">Destaque Home</span>
                            </label>
                          </div>
                        </div>
                        <div>
                          <label className="text-[9px] font-black uppercase text-slate-400 block mb-1.5 ml-1">Descrição</label>
                          <textarea value={newCategoryDesc} onChange={e => setNewCategoryDesc(e.target.value)} className="w-full bg-slate-50 px-3 py-2 rounded-xl border border-slate-100 font-bold text-xs resize-none h-16 outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                        </div>

                        {/* BANNER DA CATEGORIA */}
                        <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                          <label className="text-[10px] font-black uppercase text-slate-400 block">🖼️ Banner da Categoria</label>
                          <p className="text-[9px] text-slate-400 font-medium">Formato recomendado: JPG/WebP · Proporção 16:4 · Mín. 1200×300px</p>

                          {newCategoryBannerUrl && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={newCategoryBannerUrl}
                                alt="Preview do banner"
                                className="w-full h-24 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setNewCategoryBannerUrl('')}
                                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryBannerUrl}
                              onChange={e => setNewCategoryBannerUrl(e.target.value)}
                              placeholder="Cole a URL da imagem do banner..."
                              className="flex-1 bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-medium outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const sanitized = file.name
                                      .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
                                      .replace(/[^a-zA-Z0-9._-]/g, '_');
                                    const path = \`categories/banner_\${Date.now()}_\${sanitized}\`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, file, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setNewCategoryBannerUrl(urlData.publicUrl);
                                  } catch (err) {
                                    console.error('Error uploading banner:', err);
                                    alert('Erro ao fazer upload de banner.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>

                          {/* BANNER MOBILE */}
                          <label className="text-[10px] font-black uppercase text-slate-400 block pt-3">📱 Banner Mobile da Categoria (Opcional)</label>
                          {newCategoryBannerUrlMobile && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={newCategoryBannerUrlMobile}
                                alt="Preview do banner mobile"
                                className="w-full h-24 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setNewCategoryBannerUrlMobile('')}
                                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryBannerUrlMobile}
                              onChange={e => setNewCategoryBannerUrlMobile(e.target.value)}
                              placeholder="Cole a URL da imagem do banner mobile..."
                              className="flex-1 bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-medium outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const sanitized = file.name
                                      .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
                                      .replace(/[^a-zA-Z0-9._-]/g, '_');
                                    const path = \`categories/banner_mobile_\${Date.now()}_\${sanitized}\`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, file, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setNewCategoryBannerUrlMobile(urlData.publicUrl);
                                  } catch (err) {
                                    console.error('Error uploading mobile banner:', err);
                                    alert('Erro ao fazer upload do banner mobile.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* IMAGEM INFORMATIVA DA CATEGORIA */}
                        <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                          <label className="text-[10px] font-black uppercase text-slate-400 block">📋 Imagem Informativa da Categoria</label>
                          <p className="text-[9px] text-slate-400 font-medium">Exibida abaixo dos produtos. Ex: modo de uso, benefícios, composição.</p>

                          {newCategoryInfoImageUrl && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={newCategoryInfoImageUrl}
                                alt="Preview da imagem informativa"
                                className="w-full h-24 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setNewCategoryInfoImageUrl('')}
                                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryInfoImageUrl}
                              onChange={e => setNewCategoryInfoImageUrl(e.target.value)}
                              placeholder="Cole a URL da imagem informativa..."
                              className="flex-1 bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-medium outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const sanitized = file.name
                                      .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
                                      .replace(/[^a-zA-Z0-9._-]/g, '_');
                                    const path = \`categories/info_\${Date.now()}_\${sanitized}\`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, file, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setNewCategoryInfoImageUrl(urlData.publicUrl);
                                  } catch (err) {
                                    console.error('Error uploading info image:', err);
                                    alert('Erro ao fazer upload da imagem informativa.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>

                          {/* IMAGEM INFORMATIVA MOBILE */}
                          <label className="text-[10px] font-black uppercase text-slate-400 block pt-3">📱 Imagem Informativa Mobile (Opcional)</label>
                          {newCategoryInfoImageUrlMobile && (
                            <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-white">
                              <img
                                src={newCategoryInfoImageUrlMobile}
                                alt="Preview da imagem informativa mobile"
                                className="w-full h-24 object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => setNewCategoryInfoImageUrlMobile('')}
                                className="absolute top-2 right-2 bg-red-500 text-white rounded-full p-1 hover:bg-red-600"
                              >
                                <X size={12} />
                              </button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={newCategoryInfoImageUrlMobile}
                              onChange={e => setNewCategoryInfoImageUrlMobile(e.target.value)}
                              placeholder="Cole a URL da imagem informativa mobile..."
                              className="flex-1 bg-white border border-slate-200 px-3 py-2.5 rounded-xl text-xs font-medium outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const sanitized = file.name
                                      .normalize('NFD').replace(/[\\u0300-\\u036f]/g, '')
                                      .replace(/[^a-zA-Z0-9._-]/g, '_');
                                    const path = \`categories/info_mobile_\${Date.now()}_\${sanitized}\`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, file, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setNewCategoryInfoImageUrlMobile(urlData.publicUrl);
                                  } catch (err) {
                                    console.error('Error uploading mobile info image:', err);
                                    alert('Erro ao fazer upload da imagem informativa mobile.');
                                  }
                                }}
                                className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                              />
                              <button type="button" className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 whitespace-nowrap">
                                <Upload size={14} /> Upload
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* SUBCATEGORIAS */}
                        <div className="space-y-4 bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] font-black uppercase text-slate-450 block ml-1">🏷️ Subcategorias</label>
                            <button
                              type="button"
                              onClick={() => {
                                const name = prompt('Digite o nome da subcategoria:');
                                if (!name) return;
                                const ordStr = prompt('Ordem de exposição (ex: 1, 2, 3):', '0');
                                const order = parseInt(ordStr) || 0;
                                const discStr = prompt('Porcentagem de desconto para Afiliados/Gestores (ex: 10 para 10%):', '0');
                                const discount = (parseFloat(discStr) || 0) / 100;
                                const newSub = {
                                  id: \`sub_\${Date.now()}\`,
                                  name,
                                  order,
                                  affiliateDiscountPercentage: discount
                                };
                                setNewCategorySubCategories(prev => [...prev, newSub].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)));
                              }}
                              className="text-[9px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg hover:bg-blue-600 hover:text-white transition-all"
                            >
                              + Adicionar
                            </button>
                          </div>

                          {newCategorySubCategories.length > 0 ? (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                              {newCategorySubCategories.map((sub, idx) => (
                                <div key={sub.id} className="flex gap-2 items-center bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm justify-between">
                                  <div className="flex gap-2 items-center">
                                    <span className="w-5 h-5 rounded-full bg-slate-100 flex items-center justify-center text-[9px] font-black text-slate-500">
                                      {sub.order ?? 0}
                                    </span>
                                    <div>
                                      <span className="text-xs font-bold text-slate-800">{sub.name}</span>
                                      {sub.affiliateDiscountPercentage !== undefined && sub.affiliateDiscountPercentage > 0 && (
                                        <p className="text-[8px] font-black text-emerald-600 uppercase tracking-wider">
                                          {(sub.affiliateDiscountPercentage * 100).toFixed(0)}% Desconto
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const name = prompt('Editar nome da subcategoria:', sub.name);
                                        if (!name) return;
                                        const ordStr = prompt('Editar ordem:', (sub.order ?? 0).toString());
                                        const order = parseInt(ordStr) || 0;
                                        const discStr = prompt('Editar porcentagem de desconto (ex: 10 para 10%):', ((sub.affiliateDiscountPercentage || 0) * 100).toString());
                                        const discount = (parseFloat(discStr) || 0) / 100;
                                        setNewCategorySubCategories(prev =>
                                          prev.map((s, i) => i === idx ? { ...s, name, order, affiliateDiscountPercentage: discount } : s).sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                                        );
                                      }}
                                      className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                    >
                                      <Edit size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setNewCategorySubCategories(prev => prev.filter((_, i) => i !== idx))}
                                      className="p-1 text-red-500 hover:bg-red-50 rounded"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[10px] text-slate-400 text-center py-2 font-medium">Nenhuma subcategoria cadastrada</p>
                          )}
                        </div>

                        {/* VÍDEOS DE USO */}
                        <div className="space-y-4 bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                          <div className="flex justify-between items-center">
                            <label className="text-[10px] font-black uppercase text-slate-450 block ml-1">🎬 Vídeos de Uso</label>
                            <button
                              type="button"
                              onClick={() => {
                                const url = prompt('Digite a URL do vídeo do YouTube:');
                                if (!url) return;
                                const title = prompt('Título do vídeo:');
                                if (!title) return;
                                const description = prompt('Descrição (opcional):') || '';
                                const newVid = {
                                  id: \`vid_\${Date.now()}\`,
                                  url,
                                  title,
                                  description
                                };
                                setNewCategoryVideos(prev => [...prev, newVid]);
                              }}
                              className="text-[9px] font-black uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1.5 rounded-lg hover:bg-blue-600 hover:text-white transition-all"
                            >
                              + Adicionar
                            </button>
                          </div>

                          {newCategoryVideos.length > 0 ? (
                            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                              {newCategoryVideos.map((vid, idx) => (
                                <div key={vid.id} className="flex gap-2 items-center bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm justify-between">
                                  <div className="flex-1 min-w-0 pr-4">
                                    <span className="text-xs font-bold text-slate-800 block truncate">{vid.title}</span>
                                    <span className="text-[9px] text-slate-400 font-mono block truncate">{vid.url}</span>
                                  </div>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const url = prompt('Editar URL:', vid.url);
                                        if (!url) return;
                                        const title = prompt('Editar Título:', vid.title);
                                        if (!title) return;
                                        const description = prompt('Editar Descrição:', vid.description || '');
                                        setNewCategoryVideos(prev =>
                                          prev.map((v, i) => i === idx ? { ...v, url, title, description } : v)
                                        );
                                      }}
                                      className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                    >
                                      <Edit size={12} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setNewCategoryVideos(prev => prev.filter((_, i) => i !== idx))}
                                      className="p-1 text-red-500 hover:bg-red-50 rounded"
                                    >
                                      <Trash2 size={12} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[10px] text-slate-400 text-center py-2 font-medium">Nenhum vídeo cadastrado</p>
                          )}
                        </div>

                        <div className="flex gap-3 pt-4 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              setShowCategoryForm(false);
                              setEditingCategory(null);
                            }}
                            className="flex-1 h-10 border border-slate-200 hover:bg-slate-50 text-slate-500 rounded-xl font-black uppercase text-xs tracking-wider"
                          >
                            Cancelar
                          </button>
                          <button type="submit" className="flex-[2] h-10 bg-[#002b5c] text-white rounded-xl font-black uppercase text-xs tracking-wider hover:brightness-110 transition-all shadow-md">
                            {editingCategory ? 'Salvar Alterações' : 'Criar Categoria'}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                </div>
              )}`;

  content = content.substring(0, start_idx) + new_grid_layout + content.substring(actual_end_idx);
  console.log("Successfully replaced category layout.");
} else {
  console.log("Error: indexes not found.");
}

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Finished running category module modernization.");
