import React, { useState, useMemo } from 'react';
import { supabase } from '../../src/lib/supabase';
import { Product, Category, SubCategory } from '../../types';
import { PlusCircle, Search, Edit2, Trash2, ArrowRight, X, AlertCircle, Save, Info, RefreshCw, Filter, Image as ImageIcon, Upload, ChevronDown, Package, ClipboardList, Ruler, Layers, Scale, Edit, ArrowLeft } from 'lucide-react';
import { compressImage } from '../../src/utils/imageUtils';

interface AdminProductsProps {
  products: Product[];
  categories: Category[];
  onAddProduct: (product: Product) => void;
  onUpdateProduct: (product: Product) => void;
  onDeleteProduct: (id: string) => void;
  onUpdateCategories?: (categories: Category[]) => void;
  setErrorMessage: (msg: string | null) => void;
  setSuccessMessage: (msg: string | null) => void;
  onLoadUsers?: () => void;
  onRefreshProducts?: () => void;
}

const AdminProducts: React.FC<AdminProductsProps> = ({
  products, categories, onAddProduct, onUpdateProduct, onDeleteProduct, onUpdateCategories, setErrorMessage, setSuccessMessage, onLoadUsers, onRefreshProducts
}) => {
    const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productFormTab, setProductFormTab] = useState<'info' | 'tech' | 'sizes'>('info');
  const [productForm, setProductForm] = useState({
    name: '', sku: '', ncm: '', cfop: '', cstCsosn: '', description: '', usageInstructions: '', importantInfo: '', includedItems: '', price: '', categoryId: '', subCategoryId: '', images: [] as string[], stock: '',
    sizes: [] as string[], sizePrices: [] as string[],
    weight: '', width: '', height: '', length: '',
    variationDimensions: {} as { [key: string]: { weight: number, height: number, width: number, length: number } },
    variationSkus: {} as { [key: string]: string },
    variationImages: {} as { [key: string]: string },
    variationStock: {} as { [key: string]: string },
    fragranceIcon: '',
    is_enabled: true,
    showFragrance: true, isMarketingKit: false, isOneTimePurchase: false, isAdhesionKit: false
  });
  const [productStatusFilter, setProductStatusFilter] = useState('ALL');
  const [productCategoryFilter, setProductCategoryFilter] = useState('ALL');
  const [productsPage, setProductsPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState("");
  const [showProductFilters, setShowProductFilters] = useState(false);
  const ITEMS_PER_PAGE = 20;
  const [isMigrating, setIsMigrating] = useState(false);
  
  // Handlers
    const handleAddSize = () => {
    setProductForm(prev => ({
      ...prev,
      sizes: [...prev.sizes, ''],
      sizePrices: [...prev.sizePrices, ''],
      variationDimensions: { ...prev.variationDimensions },
      variationSkus: { ...prev.variationSkus },
      variationImages: { ...prev.variationImages },
      variationStock: { ...prev.variationStock }
    }));
  };
  
    const handleRemoveSize = (index: number) => {
    const newSizes = [...productForm.sizes];
    const newPrices = [...productForm.sizePrices];
    const removedSize = newSizes[index];
    newSizes.splice(index, 1);
    newPrices.splice(index, 1);
    const newVariationDimensions = { ...productForm.variationDimensions };
    const newVariationSkus = { ...productForm.variationSkus };
    const newVariationImages = { ...productForm.variationImages };
    const newVariationStock = { ...productForm.variationStock };
    if (removedSize) {
      delete newVariationDimensions[removedSize];
      delete newVariationSkus[removedSize];
      delete newVariationImages[removedSize];
      delete newVariationStock[removedSize];
    }
    setProductForm(prev => ({
      ...prev,
      sizes: newSizes,
      sizePrices: newPrices,
      variationDimensions: newVariationDimensions,
      variationSkus: newVariationSkus,
      variationImages: newVariationImages,
      variationStock: newVariationStock
    }));
  };

  const handleRenameVariation = (idx: number, newName: string) => {
    setProductForm(prev => {
      const oldName = prev.sizes[idx];
      const sizes = [...prev.sizes];
      sizes[idx] = newName;
      const moveKey = <T,>(map: { [key: string]: T }) => {
        const next = { ...map };
        if (oldName && next[oldName] !== undefined) {
          next[newName] = next[oldName];
          delete next[oldName];
        }
        return next;
      };
      return {
        ...prev,
        sizes,
        variationDimensions: moveKey(prev.variationDimensions),
        variationSkus: moveKey(prev.variationSkus),
        variationImages: moveKey(prev.variationImages),
        variationStock: moveKey(prev.variationStock)
      };
    });
  };

  const handleVariationDimension = (size: string, field: 'weight' | 'height' | 'width' | 'length', value: string) => {
    setProductForm(prev => {
      const current = prev.variationDimensions[size] || { weight: 0, height: 0, width: 0, length: 0 };
      return { ...prev, variationDimensions: { ...prev.variationDimensions, [size]: { ...current, [field]: parseFloat(value) || 0 } } };
    });
  };

  const handleVariationImageUpload = async (size: string, file?: File) => {
    if (!file) return;
    try {
      const compressed = await compressImage(file, 800, 0.8) as Blob;
      const ext = file.name.split('.').pop();
      const path = `products/var_${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from('onbio-images')
        .upload(path, compressed, { contentType: file.type, upsert: true });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
      setProductForm(prev => ({ ...prev, variationImages: { ...prev.variationImages, [size]: urlData.publicUrl } }));
    } catch (err) {
      alert('Erro ao fazer upload da imagem da variação.');
    }
  };
  
    const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (productForm.images.length >= 3) {
        alert('Limite máximo de 3 imagens atingido.');
        return;
      }

      try {
        // 1. Compress image
        const compressedBlob = await compressImage(file, 1000, 0.6) as Blob;

        // 2. Upload to Storage
        const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
        const { data, error } = await supabase.storage
          .from('onbio-images')
          .upload(`products/${fileName}`, compressedBlob, {
            contentType: 'image/webp'
          });

        if (error) throw error;

        // 3. Get Public URL
        const { data: { publicUrl } } = supabase.storage
          .from('onbio-images')
          .getPublicUrl(data.path);

        setProductForm(prev => ({
          ...prev,
          images: [...prev.images, publicUrl]
        }));
      } catch (err) {
        console.error('Error uploading image:', err);
        setErrorMessage('Erro ao carregar imagem. Tente novamente.');
        setTimeout(() => setErrorMessage(null), 5000);
      }
    }
  };
  
    const handleRemoveProductImage = (index: number) => {
    setProductForm(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };
  
    const handleProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Product = {
      id: editingProduct ? editingProduct.id : `p_${Date.now()}`,
      sku: productForm.sku,
      ncm: productForm.ncm,
      cfop: productForm.cfop,
      cstCsosn: productForm.cstCsosn,
      name: productForm.name,
      description: productForm.description,
      usageInstructions: productForm.usageInstructions,
      importantInfo: productForm.importantInfo,
      includedItems: productForm.includedItems,
      price: parseFloat(productForm.price) || 0,
      categoryId: productForm.categoryId,
      subCategoryId: productForm.subCategoryId || undefined,
      images: productForm.images.length > 0 ? productForm.images : ['https://placehold.co/400'],
      stock: parseInt(productForm.stock) || 0,
      sizes: productForm.sizes.length > 0 ? productForm.sizes : undefined,
      sizePrices: productForm.sizePrices.length > 0 ? productForm.sizePrices.map(p => parseFloat(p) || 0) : undefined,
      weight: parseFloat(productForm.weight) || undefined,
      width: parseFloat(productForm.width) || undefined,
      height: parseFloat(productForm.height) || undefined,
      length: parseFloat(productForm.length) || undefined,
      variationDimensions: productForm.variationDimensions,
      variationSkus: Object.keys(productForm.variationSkus).length > 0 ? productForm.variationSkus : undefined,
      variationImages: Object.keys(productForm.variationImages).length > 0 ? productForm.variationImages : undefined,
      variationStock: Object.fromEntries(
        productForm.sizes
          .filter(s => s && (productForm.variationStock[s] ?? '').toString().trim() !== '')
          .map(s => [s, parseInt(productForm.variationStock[s], 10) || 0])
      ),
      fragranceIcon: productForm.fragranceIcon,
      is_enabled: productForm.is_enabled,
      showFragrance: productForm.showFragrance, isMarketingKit: productForm.isMarketingKit, isOneTimePurchase: productForm.isOneTimePurchase, isAdhesionKit: productForm.isAdhesionKit
    };
    if (editingProduct) onUpdateProduct(data);
    else onAddProduct(data);
    setShowAddProduct(false);
    setEditingProduct(null);
    setProductFormTab('info');
  };
  
    const handleMigration = async () => {
    if (!window.confirm('Iniciar migração de imagens Base64 para Storage? Isso corrigirá a lentidão.')) return;

    console.log('[Migration] Iniciando...');
    let migratedCount = 0;

    try {
      // 1. Migrate Products
      for (const p of products) {
        let hasBase64 = false;
        const newImages = await Promise.all(p.images.map(async (img, idx) => {
          if (img.startsWith('data:image')) {
            hasBase64 = true;
            console.log(`[Migration] Migrando imagem ${idx + 1} do produto: ${p.name}`);

            // Convert base64 to Blob
            const res = await fetch(img);
            const blob = await res.blob();

            const fileName = `migrated_${p.id}_${idx}_${Date.now()}.jpg`;
            const { data, error } = await supabase.storage
              .from('onbio-images')
              .upload(`products/${fileName}`, blob, { contentType: 'image/jpeg' });

            if (error) throw error;

            const { data: { publicUrl } } = supabase.storage
              .from('onbio-images')
              .getPublicUrl(data.path);

            return publicUrl;
          }
          return img;
        }));

        if (hasBase64) {
          console.log(`[Migration] Atualizando produto ${p.name} no banco...`);
          const { error } = await supabase
            .from('products')
            .update({ images: newImages })
            .eq('id', p.id);

          if (error) throw error;
          migratedCount++;
        }
      }

      // 2. Migrate Site Customization (Banners and Logo)
      const { data: config } = await supabase.from('site_customization').select('*').single();
      if (config) {
        let needsUpdate = false;
        const updates: any = {};

        // Migrate Logo
        if (config.logo?.startsWith('data:image')) {
          console.log('[Migration] Migrando Logo...');
          const res = await fetch(config.logo);
          const blob = await res.blob();
          const { data, error } = await supabase.storage
            .from('onbio-images')
            .upload(`branding/migrated_logo_${Date.now()}.jpg`, blob, { contentType: 'image/jpeg' });
          if (!error) {
            const { data: { publicUrl } } = supabase.storage.from('onbio-images').getPublicUrl(data.path);
            updates.logo = publicUrl;
            needsUpdate = true;
          }
        }

        // Migrate Banners
        if (config.banners?.some((b: string) => b.startsWith('data:image'))) {
          console.log('[Migration] Migrando Banners...');
          const newBanners = await Promise.all(config.banners.map(async (b: string, idx: number) => {
            if (b.startsWith('data:image')) {
              const res = await fetch(b);
              const blob = await res.blob();
              const { data, error } = await supabase.storage
                .from('onbio-images')
                .upload(`banners/migrated_banner_${idx}_${Date.now()}.jpg`, blob, { contentType: 'image/jpeg' });
              if (!error) {
                const { data: { publicUrl } } = supabase.storage.from('onbio-images').getPublicUrl(data.path);
                return publicUrl;
              }
            }
            return b;
          }));
          updates.banners = newBanners;
          needsUpdate = true;
        }

        if (needsUpdate) {
          await supabase.from('site_customization').update(updates).eq('id', config.id);
          console.log('[Migration] Configurações do site atualizadas.');
        }
      }

      setSuccessMessage(`Sucesso! ${migratedCount} produtos migrados.`);
      setTimeout(() => setSuccessMessage(null), 5000);
      if (onLoadUsers) onLoadUsers(); // Trigger refresh if available
    } catch (err) {
      console.error('[Migration] Erro:', err);
      setErrorMessage('Erro durante a migração. Verifique o console.');
      setTimeout(() => setErrorMessage(null), 5000);
    }
  };
  
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || p.sku?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchStatus = productStatusFilter === 'ALL' || (productStatusFilter === 'ACTIVE' ? p.is_enabled !== false : p.is_enabled === false);
      const matchCategory = productCategoryFilter === 'ALL' || p.categoryId === productCategoryFilter;
      return matchSearch && matchStatus && matchCategory;
    });
  }, [products, searchTerm, productStatusFilter, productCategoryFilter]);

  return (
    <div className="space-y-4">
              {/* Cabeçalho do Módulo */}
              <div className="flex justify-between items-center bg-white p-3 px-4 rounded-xl border border-slate-100 shadow-sm">
                <div>
                  <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">Controle de Produtos</h3>
                  <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-0.5">Gestão de catálogo, estoque, preços e variações</p>
                </div>
                <div className="flex items-center gap-3">
                  {onRefreshProducts && (
                    <button
                      type="button"
                      onClick={() => {
                        onRefreshProducts();
                        setSuccessMessage('Atualizando catálogo e saldos...');
                        setTimeout(() => setSuccessMessage(null), 3000);
                      }}
                      title="Atualizar estoque e dados com o banco"
                      className="p-2.5 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition-all shadow-2xs"
                    >
                      <RefreshCw size={14} />
                    </button>
                  )}
                  <button
                    onClick={() => { setEditingProduct(null); setProductForm({ name: '', sku: '', ncm: '', cfop: '', cstCsosn: '', description: '', usageInstructions: '', importantInfo: '', includedItems: '', price: '', categoryId: '', subCategoryId: '', images: [], stock: '', sizes: [], sizePrices: [], weight: '', width: '', height: '', length: '', variationDimensions: {}, variationSkus: {}, variationImages: {}, variationStock: {}, fragranceIcon: '', is_enabled: true, showFragrance: true, isMarketingKit: false, isOneTimePurchase: false, isAdhesionKit: false }); setProductFormTab('info'); setShowAddProduct(true); }}
                    className="bg-[#002b5c] text-white px-4 py-2 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:brightness-110 transition-all shadow-md active:scale-95"
                  >
                    <PlusCircle size={16} /> Novo Produto
                  </button>
                  <button
                    onClick={() => setShowProductFilters(!showProductFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${showProductFilters ? 'bg-[#002b5c] text-white shadow-md' : 'bg-slate-50 text-slate-500 border border-slate-100 hover:bg-slate-100'}`}
                  >
                    <Filter size={14} /> Filtrar
                  </button>
                </div>
              </div>

              {/* Filtros */}
              {showProductFilters && (
                <div className="bg-white p-3.5 rounded-xl border border-slate-100 shadow-sm animate-in slide-in-from-top-2 duration-200">
                  <div className="flex flex-col md:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                      <input
                        type="text"
                        placeholder="Pesquisar produtos..."
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-100 pl-10 pr-4 py-2.5 rounded-xl font-medium outline-none focus:border-[#002b5c] transition-all"
                      />
                    </div>
                    <select
                      value={productStatusFilter}
                      onChange={e => setProductStatusFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-xl font-medium text-slate-700 outline-none focus:border-[#002b5c] transition-all min-w-[150px]"
                    >
                      <option value="ALL">Todos os Status</option>
                      <option value="ACTIVE">Ativos</option>
                      <option value="INACTIVE">Inativos</option>
                    </select>
                    <select
                      value={productCategoryFilter}
                      onChange={e => setProductCategoryFilter(e.target.value)}
                      className="bg-slate-50 border border-slate-100 px-4 py-2.5 rounded-xl font-medium text-slate-700 outline-none focus:border-[#002b5c] transition-all min-w-[150px]"
                    >
                      <option value="ALL">Todas as Categorias</option>
                      {categories.map(c => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
              {showAddProduct && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
                  <div className="bg-white w-full max-w-6xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[92vh]">
                    <form onSubmit={handleProductSubmit} className="flex flex-col flex-1 min-h-0">
                      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#002b5c] text-white flex items-center justify-center shadow-md shadow-[#002b5c]/10">
                          <Package size={18} />
                        </div>
                        <div>
                          <h3 className="text-lg font-black text-[#002b5c] italic tracking-tight">{editingProduct ? 'Editar Produto' : 'Cadastrar Novo Produto'}</h3>
                          <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-0.5">Informações e configurações do produto</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest ${productForm.is_enabled ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-50 text-slate-400'}`}>
                          {productForm.is_enabled ? 'Produto Ativo' : 'Produto Inativo'}
                        </span>
                        <button
                          onClick={() => { setShowAddProduct(false); setProductFormTab('info'); }}
                          className="p-2 bg-white border border-slate-200 text-slate-400 hover:text-red-500 rounded-xl hover:bg-slate-50 hover:shadow-sm transition-all"
                        >
                          <X size={18} />
                        </button>
                      </div>
                    </div>
                    <div className="px-6 py-3 bg-white border-b border-slate-100 flex gap-4 overflow-x-auto scrollbar-hide">
                      {[
                        { id: 'info', label: 'Informações', icon: <ClipboardList size={14} /> },
                        { id: 'tech', label: 'Técnicas & Fiscais', icon: <Ruler size={14} /> },
                        { id: 'sizes', label: 'Variações', icon: <Layers size={14} /> }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setProductFormTab(tab.id as any)}
                          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap ${
                            productFormTab === tab.id
                              ? 'bg-[#ebf3fe] text-[#002b5c] shadow-sm shadow-blue-500/5'
                              : 'text-slate-400 hover:text-[#002b5c] hover:bg-slate-50'
                          }`}
                        >
                          {tab.icon}
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex-1 overflow-y-auto bg-slate-50/70 p-4 md:p-5 space-y-3">
                      {productFormTab === 'info' && <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-300"><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Nome Comercial *</label><input required placeholder="Ex: Onbio Bio Tech" value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:border-[#002b5c] focus:bg-white transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">SKU</label><input placeholder="SKU" value={productForm.sku} onChange={e => setProductForm({ ...productForm, sku: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none uppercase focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Preço Base *</label><input required type="number" step="0.01" value={productForm.price} onChange={e => setProductForm({ ...productForm, price: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Categoria *</label><div className="relative"><select required value={productForm.categoryId} onChange={e => setProductForm({ ...productForm, categoryId: e.target.value, subCategoryId: '' })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs appearance-none cursor-pointer outline-none focus:bg-white focus:border-[#002b5c] transition-all"><option value="">Selecione...</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select><ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} /></div></div>{(() => { const selectedCat = categories.find(c => c.id === productForm.categoryId); const subCats = selectedCat?.subCategories ? [...selectedCat.subCategories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) : []; if (!subCats || subCats.length === 0) return null; return (<div className="space-y-1.5 md:col-span-2"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Subcategoria / Linha *</label><div className="flex gap-2 flex-wrap">{subCats.map(sc => (<button key={sc.id} type="button" onClick={() => setProductForm({ ...productForm, subCategoryId: sc.id })} className={`px-4 py-2 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all border ${productForm.subCategoryId === sc.id ? 'bg-[#002b5c] text-white border-[#002b5c] shadow-md' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}`}>{sc.name}</button>))}</div></div>); })()}<div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Estoque Inicial *</label><input required type="number" value={productForm.stock} onChange={e => setProductForm({ ...productForm, stock: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5 flex items-center pt-5"><label className="flex items-center gap-2 cursor-pointer group"><div className="relative"><input type="checkbox" className="sr-only peer" checked={productForm.is_enabled} onChange={e => setProductForm({ ...productForm, is_enabled: e.target.checked })} /><div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div></div><div className="flex flex-col"><span className="text-[9px] font-black uppercase text-slate-400 group-hover:text-[#002b5c] transition-colors leading-tight">Produto Ativo</span><span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Disponível para venda na loja</span></div></label></div></div><div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Descrição Comercial *</label><textarea required value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16 transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Modo de Uso</label><textarea value={productForm.usageInstructions} onChange={e => setProductForm({ ...productForm, usageInstructions: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16 transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Informações Importantes</label><textarea value={productForm.importantInfo} onChange={e => setProductForm({ ...productForm, importantInfo: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16 transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Itens Inclusos</label><textarea value={productForm.includedItems} onChange={e => setProductForm({ ...productForm, includedItems: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16 transition-all" /></div></div>                  <div className="space-y-4"><label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block ml-1">Galeria (Até 3)</label><div className="grid grid-cols-4 md:grid-cols-6 gap-4">{productForm.images.map((img, idx) => (<div key={idx} className="relative aspect-square bg-slate-50 border border-slate-100 rounded-2xl overflow-hidden shadow-sm"><img src={img} className="w-full h-full object-contain" /><button type="button" onClick={() => handleRemoveProductImage(idx)} className="absolute top-2 right-2 p-1.5 bg-red-500 text-white rounded-lg opacity-0 hover:opacity-100 transition-all"><X size={12} /></button></div>))}{productForm.images.length < 3 && (<label className="aspect-square bg-slate-50 border-2 border-dashed border-slate-200 p-4 rounded-2xl flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-[#002b5c] hover:bg-white transition-all"><input type="file" accept="image/*" className="hidden" onChange={handleProductImageUpload} /><Upload size={18} /></label>)}</div></div>

                        {/* UPLOAD DO ÍCONE DA FRAGRÂNCIA */}
                        <div className="space-y-3 bg-slate-50 p-6 rounded-[2rem] border border-slate-100">
                          <div className="flex justify-between items-center flex-wrap gap-4">
                            <div>
                              <label className="text-[10px] font-black uppercase text-slate-450 block ml-1">🎨 Ícone/Ilustração da Fragrância (No topo do card)</label>
                              <p className="text-[9px] text-slate-400 font-medium ml-1">Imagem que aparecerá logo acima do frasco do produto (ex: ramo de lavanda, folhas, etc.)</p>
                            </div>
                            <div className="flex items-center">
                              <label className="flex items-center gap-2 cursor-pointer group">
                                <div className="relative">
                                  <input type="checkbox" className="sr-only peer" checked={productForm.showFragrance} onChange={e => setProductForm({ ...productForm, showFragrance: e.target.checked })} />
                                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div>
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-[9px] font-black uppercase text-slate-400 group-hover:text-[#002b5c] transition-colors leading-tight">Exibir Nome e Ícone</span>
                                  <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Mostrar fragrância no topo do card</span>
                                </div>
                              </label>
                            </div>
                            
                            {/* TOGGLE KIT DE DIVULGAÇÃO */}
                            <div className="flex items-center">
                              <label className="flex items-center gap-2 cursor-pointer group">
                                <div className="relative">
                                  <input type="checkbox" className="sr-only peer" checked={productForm.isMarketingKit} onChange={e => setProductForm({ ...productForm, isMarketingKit: e.target.checked })} />
                                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#002b5c]"></div>
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-[9px] font-black uppercase text-[#002b5c] group-hover:text-blue-800 transition-colors leading-tight">Lançamento / Kit</span>
                                  <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Painel de Performance</span>
                                </div>
                              </label>
                            </div>

                            {/* TOGGLE COMPRA ÚNICA */}
                            {productForm.isMarketingKit && (
                              <div className="flex items-center">
                                <label className="flex items-center gap-2 cursor-pointer group">
                                  <div className="relative">
                                    <input type="checkbox" className="sr-only peer" checked={productForm.isOneTimePurchase} onChange={e => setProductForm({ ...productForm, isOneTimePurchase: e.target.checked })} />
                                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-[9px] font-black uppercase text-purple-600 group-hover:text-purple-800 transition-colors leading-tight">Compra Única</span>
                                    <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Limitar a 1 por afiliado</span>
                                  </div>
                                </label>
                              </div>
                            )}

                          </div>

                          <div className="flex items-center gap-4 border-t border-slate-100 pt-3 mt-3 w-full">
                            <div className="flex items-center">
                              <label className="flex items-center gap-2 cursor-pointer group">
                                <div className="relative">
                                  <input type="checkbox" className="sr-only peer" checked={productForm.isAdhesionKit} onChange={e => setProductForm({ ...productForm, isAdhesionKit: e.target.checked })} />
                                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                                </div>
                                <div className="flex flex-col">
                                  <span className="text-[9px] font-black uppercase text-emerald-600 group-hover:text-emerald-800 transition-colors leading-tight">Kit de Adesão</span>
                                  <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Exclusivo Pré-Cadastro</span>
                                </div>
                              </label>
                            </div>
                          </div>

                          {(productForm.isMarketingKit || productForm.isAdhesionKit) && (
                            <div className="w-full bg-amber-50/90 border border-amber-200 rounded-xl p-2.5 flex items-start gap-2.5 mt-2">
                              <Info size={15} className="text-amber-600 shrink-0 mt-0.5" />
                              <div className="text-[10px] text-amber-900 leading-snug">
                                <span className="font-black uppercase tracking-wide">Sem Comissão para Afiliado / Gestor:</span>
                                <p className="mt-0.5 text-amber-800 font-medium">
                                  Por regra da plataforma, produtos configurados como <strong>Kit de Adesão</strong> ou <strong>Lançamento / Kit</strong> não geram comissão para nenhum afiliado ou gestor. O valor da venda é destinado 100% à plataforma.
                                </p>
                              </div>
                            </div>
                          )}

                          {productForm.fragranceIcon && (
                            <div className="relative w-28 h-12 rounded-xl overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
                              <img src={productForm.fragranceIcon} alt="Preview fragrância" className="h-full object-contain" />
                              <button type="button" onClick={() => setProductForm({ ...productForm, fragranceIcon: '' })} className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 hover:bg-red-650"><X size={10} /></button>
                            </div>
                          )}

                          <div className="flex gap-2">
                            <input
                              type="text"
                              placeholder="URL da imagem da fragrância..."
                              value={productForm.fragranceIcon}
                              onChange={e => setProductForm({ ...productForm, fragranceIcon: e.target.value })}
                              className="flex-1 bg-white border border-slate-200 px-4 py-2.5 rounded-xl text-xs font-bold outline-none focus:border-[#002b5c]"
                            />
                            <div className="relative">
                              <input
                                type="file"
                                accept="image/*"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const compressed = await compressImage(file, 400, 0.8) as Blob;
                                    const ext = file.name.split('.').pop();
                                    const path = `products/frag_${Date.now()}.${ext}`;
                                    const { data, error } = await supabase.storage
                                      .from('onbio-images')
                                      .upload(path, compressed, { contentType: file.type, upsert: true });
                                    if (error) throw error;
                                    const { data: urlData } = supabase.storage.from('onbio-images').getPublicUrl(path);
                                    setProductForm({ ...productForm, fragranceIcon: urlData.publicUrl });
                                  } catch (err) {
                                    alert('Erro ao fazer upload da ilustração da fragrância.');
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

                      </div>}
                      {productFormTab === 'tech' && <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-300"><div className="grid grid-cols-1 sm:grid-cols-2 gap-4"><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Peso (kg)</label><input type="number" step="0.001" value={productForm.weight} onChange={e => setProductForm({ ...productForm, weight: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Largura (cm)</label><input type="number" value={productForm.width} onChange={e => setProductForm({ ...productForm, width: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Altura (cm)</label><input type="number" value={productForm.height} onChange={e => setProductForm({ ...productForm, height: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Comprimento (cm)</label><input type="number" value={productForm.length} onChange={e => setProductForm({ ...productForm, length: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div></div><div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100"><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">NCM</label><input value={productForm.ncm} onChange={e => setProductForm({ ...productForm, ncm: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">CFOP</label><input value={productForm.cfop} onChange={e => setProductForm({ ...productForm, cfop: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div><div className="space-y-1.5"><label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">CST/CSOSN</label><input value={productForm.cstCsosn} onChange={e => setProductForm({ ...productForm, cstCsosn: e.target.value })} className="w-full bg-slate-50 border border-slate-100 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c] transition-all" /></div></div></div>}
                      {productFormTab === 'sizes' && <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-300">
                        <div className="space-y-3">
                          {productForm.sizes.map((s, idx) => (
                            <div key={idx} className="bg-slate-50/80 p-3.5 rounded-xl border border-slate-200/80 space-y-2.5 hover:border-slate-300 transition-all">
                              {/* Linha principal: Nome, SKU, Preço, Estoque, Excluir */}
                              <div className="grid grid-cols-12 gap-2 items-end">
                                <div className="col-span-12 sm:col-span-4 space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-500 tracking-wider block ml-0.5">Descrição / Nome *</label>
                                  <input
                                    value={s}
                                    placeholder="Ex: P, M, G ou 1 Litro"
                                    onChange={e => handleRenameVariation(idx, e.target.value)}
                                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg font-bold text-xs outline-none focus:border-[#002b5c] transition-all"
                                  />
                                </div>
                                <div className="col-span-6 sm:col-span-3 space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-500 tracking-wider block ml-0.5">SKU</label>
                                  <input
                                    placeholder="Ex: SKU-P"
                                    value={productForm.variationSkus?.[s] || ''}
                                    onChange={e => {
                                      const nvs = { ...(productForm.variationSkus || {}) };
                                      nvs[s] = e.target.value;
                                      setProductForm({ ...productForm, variationSkus: nvs });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-3 py-1.5 rounded-lg font-bold text-xs uppercase outline-none focus:border-[#002b5c] transition-all"
                                  />
                                </div>
                                <div className="col-span-3 sm:col-span-2 space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-500 tracking-wider block ml-0.5">Preço (R$)</label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    value={productForm.sizePrices[idx]}
                                    onChange={e => {
                                      const np = [...productForm.sizePrices];
                                      np[idx] = e.target.value;
                                      setProductForm({ ...productForm, sizePrices: np });
                                    }}
                                    className="w-full bg-white border border-slate-200 px-2.5 py-1.5 rounded-lg font-bold text-xs outline-none focus:border-[#002b5c] transition-all"
                                  />
                                </div>
                                <div className="col-span-2 sm:col-span-2 space-y-1">
                                  <label className="text-[9px] font-black uppercase text-emerald-700 tracking-wider block ml-0.5">Est. Variação</label>
                                  <input
                                    type="number"
                                    min="0"
                                    placeholder="0"
                                    value={productForm.variationStock?.[s] ?? ''}
                                    onChange={e => {
                                      const nst = { ...(productForm.variationStock || {}) };
                                      nst[s] = e.target.value;
                                      setProductForm({ ...productForm, variationStock: nst });
                                    }}
                                    className="w-full bg-white border border-emerald-300 text-emerald-900 font-black px-2.5 py-1.5 rounded-lg text-xs outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-400 transition-all"
                                  />
                                </div>
                                <div className="col-span-1 sm:col-span-1 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveSize(idx)}
                                    title="Remover variação"
                                    className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 border border-slate-200 hover:border-red-200 bg-white rounded-lg transition-all"
                                  >
                                    <Trash2 size={15} />
                                  </button>
                                </div>
                              </div>

                              {/* Linha secundária compacta: Imagem e Dimensões de frete */}
                              <div className="pt-2 border-t border-slate-200/60 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                                {/* Upload de imagem inline */}
                                <div className="md:col-span-6 flex items-center gap-2">
                                  <div className="w-8 h-8 bg-white border border-slate-200 rounded-lg flex items-center justify-center overflow-hidden shrink-0 shadow-2xs">
                                    {productForm.variationImages?.[s] ? (
                                      <img src={productForm.variationImages[s]} alt={`Preview ${s}`} className="w-full h-full object-contain" />
                                    ) : (
                                      <ImageIcon className="text-slate-350" size={14} />
                                    )}
                                  </div>
                                  <input
                                    type="text"
                                    placeholder="URL da Imagem..."
                                    value={productForm.variationImages?.[s] || ''}
                                    onChange={e => {
                                      const nvi = { ...(productForm.variationImages || {}) };
                                      nvi[s] = e.target.value;
                                      setProductForm({ ...productForm, variationImages: nvi });
                                    }}
                                    className="flex-1 bg-white border border-slate-200 px-2.5 py-1 rounded-lg text-[11px] font-bold outline-none focus:border-[#002b5c]"
                                  />
                                  <label className="px-2.5 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0">
                                    <Upload size={11} /> Upload
                                    <input
                                      type="file"
                                      accept="image/*"
                                      onChange={e => handleVariationImageUpload(s, e.target.files?.[0])}
                                      className="hidden"
                                    />
                                  </label>
                                </div>

                                {/* Dimensões para frete em linha compacta */}
                                <div className="md:col-span-6 grid grid-cols-4 gap-1.5">
                                  <div className="relative">
                                    <input
                                      type="number"
                                      step="0.001"
                                      placeholder="Peso"
                                      value={productForm.variationDimensions?.[s]?.weight || ''}
                                      onChange={e => handleVariationDimension(s, 'weight', e.target.value)}
                                      className="w-full bg-white border border-slate-200 px-2 py-1 rounded-lg text-[11px] font-bold text-center outline-none focus:border-[#002b5c]"
                                    />
                                    <span className="text-[8px] font-bold text-slate-400 block text-center uppercase tracking-tighter mt-0.5">kg</span>
                                  </div>
                                  <div className="relative">
                                    <input
                                      type="number"
                                      placeholder="Alt"
                                      value={productForm.variationDimensions?.[s]?.height || ''}
                                      onChange={e => handleVariationDimension(s, 'height', e.target.value)}
                                      className="w-full bg-white border border-slate-200 px-2 py-1 rounded-lg text-[11px] font-bold text-center outline-none focus:border-[#002b5c]"
                                    />
                                    <span className="text-[8px] font-bold text-slate-400 block text-center uppercase tracking-tighter mt-0.5">Alt cm</span>
                                  </div>
                                  <div className="relative">
                                    <input
                                      type="number"
                                      placeholder="Larg"
                                      value={productForm.variationDimensions?.[s]?.width || ''}
                                      onChange={e => handleVariationDimension(s, 'width', e.target.value)}
                                      className="w-full bg-white border border-slate-200 px-2 py-1 rounded-lg text-[11px] font-bold text-center outline-none focus:border-[#002b5c]"
                                    />
                                    <span className="text-[8px] font-bold text-slate-400 block text-center uppercase tracking-tighter mt-0.5">Larg cm</span>
                                  </div>
                                  <div className="relative">
                                    <input
                                      type="number"
                                      placeholder="Comp"
                                      value={productForm.variationDimensions?.[s]?.length || ''}
                                      onChange={e => handleVariationDimension(s, 'length', e.target.value)}
                                      className="w-full bg-white border border-slate-200 px-2 py-1 rounded-lg text-[11px] font-bold text-center outline-none focus:border-[#002b5c]"
                                    />
                                    <span className="text-[8px] font-bold text-slate-400 block text-center uppercase tracking-tighter mt-0.5">Comp cm</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}

                          <button
                            type="button"
                            onClick={handleAddSize}
                            className="w-full py-2.5 border-2 border-dashed border-slate-200 hover:border-[#002b5c] rounded-xl text-[10px] font-black uppercase text-slate-500 hover:text-[#002b5c] hover:bg-white transition-all flex items-center justify-center gap-2 shadow-2xs"
                          >
                            <PlusCircle size={15} /> Adicionar Variação / Tamanho
                          </button>
                        </div>

                        <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200/60 flex items-start gap-2.5">
                          <Info className="text-amber-600 shrink-0 mt-0.5" size={16} />
                          <p className="text-[10px] font-semibold text-amber-900 leading-snug">
                            <span className="font-black uppercase">Estoque por Variação:</span> O campo <span className="font-bold">Est. Variação</span> é debitado automaticamente em pedidos aprovados e devolvido em cancelamentos. Se deixado vazio, a variação não terá controle de saldo individual.
                          </p>
                        </div>
                      </div>}
                    </div>
                    <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex gap-3 justify-between items-center"><button type="button" onClick={() => { setShowAddProduct(false); setProductFormTab('info'); }} className="px-5 py-2.5 text-slate-400 font-black uppercase text-[10px] hover:text-red-500 transition-colors">Descartar</button><div className="flex gap-3">{productFormTab !== 'info' && <button type="button" onClick={() => setProductFormTab(productFormTab === 'tech' ? 'info' : 'sizes' ? 'tech' : 'info')} className="px-5 py-2.5 bg-white border border-slate-200 rounded-xl font-black uppercase text-[10px] hover:bg-slate-50 transition-all">Voltar</button>}{productFormTab !== 'sizes' ? <button type="button" onClick={() => setProductFormTab(productFormTab === 'info' ? 'tech' : 'sizes')} className="px-5 py-2.5 bg-[#002b5c] text-white rounded-xl font-black uppercase text-[10px] shadow hover:brightness-110 transition-all">Próximo</button> : <button type="submit" className="px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-black uppercase text-[10px] tracking-widest shadow hover:brightness-110 transition-all active:scale-95">{editingProduct ? 'Salvar' : 'Concluir'}</button>}</div></div>
                    </form>
                  </div>
                </div>
              )}
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto shadow-sm">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-400 text-[10px] uppercase font-black tracking-widest border-b border-slate-100">
                    <tr><th className="px-4 py-2.5">Produto</th><th className="px-4 py-2.5">Categoria</th><th className="px-4 py-2.5">Preço Base</th><th className="px-4 py-2.5">Estoque</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5 text-right">Ação</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(() => {
                      const filtered = products.filter(p => {
                        const matchSearch = (p.name || '').toLowerCase().includes((searchTerm || '').toLowerCase());
                        const matchStatus = productStatusFilter === 'ALL' ? true : productStatusFilter === 'ACTIVE' ? p.is_enabled !== false : p.is_enabled === false;
                        const matchCategory = productCategoryFilter === 'ALL' ? true : p.categoryId === productCategoryFilter;
                        return matchSearch && matchStatus && matchCategory;
                      });
                      const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
                      const paginated = filtered.slice((productsPage - 1) * ITEMS_PER_PAGE, productsPage * ITEMS_PER_PAGE);

                      return (
                        <>
                          {paginated.map(p => (
                            <tr key={p.id} className="hover:bg-slate-50 group">
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-3">
                                  <div className="w-11 h-11 bg-slate-50 rounded-xl border border-slate-100 p-1 flex items-center justify-center shrink-0">
                                    <img src={p.images[0]} className="w-full h-full object-contain" />
                                  </div>
                                  <div className="max-w-md">
                                    <p className="font-black text-slate-900 italic">{p.name}</p>
                                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                      <p className="text-[10px] font-mono text-slate-400 uppercase tracking-tighter">#{p.id.toUpperCase()}</p>
                                      {p.isAdhesionKit && (
                                        <span className="px-1.5 py-0.5 text-[8px] font-black uppercase rounded bg-emerald-100 text-emerald-800 border border-emerald-200">Kit Adesão</span>
                                      )}
                                      {p.isMarketingKit && (
                                        <span className="px-1.5 py-0.5 text-[8px] font-black uppercase rounded bg-blue-100 text-[#002b5c] border border-blue-200">Lançamento / Kit</span>
                                      )}
                                      {(p.isAdhesionKit || p.isMarketingKit) && (
                                        <span className="px-1.5 py-0.5 text-[8px] font-bold uppercase rounded bg-amber-100 text-amber-800 border border-amber-200 flex items-center gap-1">
                                          <span>🚫</span> 100% Plataforma (Sem Comissão)
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-[#002b5c] text-[9px] font-black uppercase">
                                  {categories.find(c => c.id === p.categoryId)?.name || '---'}
                                </span>
                              </td>
                              <td className="px-4 py-2.5"><p className="text-base font-black text-[#002b5c]">R$ {Number(p.price)}</p></td>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-2">
                                  <span className={`w-2 h-2 rounded-full ${p.stock > 10 ? 'bg-emerald-500' : 'bg-red-500'}`}></span>
                                  <p className="font-black">{p.stock} un</p>
                                </div>
                              </td>
                              <td className="px-4 py-2.5">
                                <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${p.is_enabled !== false ? 'bg-emerald-50 border-emerald-100 text-emerald-600' : 'bg-slate-50 border-slate-100 text-slate-400'}`}>
                                  {p.is_enabled !== false ? 'Ativo' : 'Inativo'}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                <div className="flex justify-end gap-1.5">
                                  <button onClick={() => {
                                    const stockMap: { [key: string]: string } = {};
                                    if (p.variationStock) {
                                      Object.entries(p.variationStock).forEach(([k, v]) => { stockMap[k] = v !== undefined && v !== null ? v.toString() : ''; });
                                    }
                                    setEditingProduct(p);
                                    setProductForm({ ...p, sku: p.sku || '', ncm: p.ncm || '', cfop: p.cfop || '', cstCsosn: p.cstCsosn || '', price: p.price.toString(), stock: p.stock.toString(), description: p.description, usageInstructions: p.usageInstructions || '', importantInfo: p.importantInfo || '', includedItems: p.includedItems || '', sizes: p.sizes || [], sizePrices: p.sizePrices ? p.sizePrices.map(sp => sp.toString()) : [], weight: p.weight?.toString() || '', width: p.width?.toString() || '', height: p.height?.toString() || '', length: p.length?.toString() || '', variationDimensions: p.variationDimensions || {}, variationSkus: p.variationSkus || {}, variationImages: p.variationImages || {}, variationStock: stockMap, fragranceIcon: p.fragranceIcon || '', is_enabled: p.is_enabled !== false, showFragrance: p.showFragrance !== false, isMarketingKit: p.isMarketingKit || false, isOneTimePurchase: p.isOneTimePurchase || false, isAdhesionKit: p.isAdhesionKit || false }); setProductFormTab('info'); setShowAddProduct(true); }} className="p-2 text-blue-600 bg-blue-50 rounded-lg"><Edit size={16} /></button>
                                  <button onClick={() => onDeleteProduct(p.id)} className="p-2 text-red-500 bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                                </div>
                              </td>
                            </tr>
                          ))}
                          {totalPages > 1 && (
                            <tr>
                              <td colSpan={5} className="px-4 py-3 bg-slate-50 border-t border-slate-100">
                                <div className="flex items-center justify-between">
                                  <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest">Página {productsPage} de {totalPages}</p>
                                  <div className="flex gap-2">
                                    <button disabled={productsPage === 1} onClick={() => { setProductsPage(p => p - 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowLeft size={16} /></button>
                                    <button disabled={productsPage === totalPages} onClick={() => { setProductsPage(p => p + 1); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 bg-white border border-slate-200 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-30"><ArrowRight size={16} /></button>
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

export default AdminProducts;

