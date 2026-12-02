import React, { useState, useMemo } from 'react';
import { supabase } from '../../src/lib/supabase';
import { Product, Category, SubCategory, ProductType, ProductAttribute, WholesaleTier, KitItem } from '../../types';
import { PlusCircle, Search, Edit2, Trash2, ArrowRight, X, AlertCircle, Save, Info, RefreshCw, Filter, Image as ImageIcon, Upload, ChevronDown, Package, ClipboardList, Ruler, Layers, Scale, Edit, ArrowLeft, Tag, Globe, FileText, Truck, Star, Plus, PlayCircle } from 'lucide-react';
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

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  SIMPLE: 'Simples (Físico)',
  VARIABLE: 'Com Variações',
  KIT: 'Kit / Combo',
  DIGITAL: 'Digital / Download',
  SERVICE: 'Serviço',
};

const ORIGIN_OPTIONS = [
  { code: 0, label: '0 — Nacional' },
  { code: 1, label: '1 — Estrangeira (Importação direta)' },
  { code: 2, label: '2 — Estrangeira (Adquirida no mercado interno)' },
  { code: 3, label: '3 — Nacional (Conteúdo importação > 40%)' },
  { code: 5, label: '5 — Nacional (Conteúdo importação <= 40%)' },
  { code: 8, label: '8 — Nacional (Conteúdo importação > 70%)' },
];

const UNIT_OPTIONS = ['UN', 'CX', 'KG', 'G', 'L', 'ML', 'M', 'PCT', 'PAR', 'KIT'];

const slugifyProduct = (val: string) =>
  val
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const createEmptyProductForm = () => ({
  productType: 'SIMPLE' as ProductType,
  name: '',
  brand: '',
  sku: '',
  gtinEan: '',
  ncm: '',
  cest: '',
  originCode: '0',
  unitOfMeasure: 'UN',
  cfop: '',
  cstCsosn: '',
  shortDescription: '',
  description: '',
  usageInstructions: '',
  importantInfo: '',
  includedItems: '',
  price: '',
  compareAtPrice: '',
  costPrice: '',
  commissionable: true,
  customCommissionPercent: '',
  categoryId: '',
  subCategoryId: '',
  images: [] as string[],
  videoUrl: '',
  stock: '',
  trackStock: true,
  allowBackorder: false,
  minStockAlert: '5',
  handlingDays: '0',
  requiresShipping: true,
  freeShipping: false,
  digitalFileUrl: '',
  minOrderQty: '1',
  maxOrderQty: '',
  wholesaleTiers: [] as { minQty: string; price: string }[],
  kitItems: [] as { productId: string; quantity: string }[],
  variationLabelsStr: '',
  attributes: [] as ProductAttribute[],
  tagsStr: '',
  customBadge: '',
  slug: '',
  seoTitle: '',
  seoDescription: '',
  isFeatured: false,
  displayOrder: '0',
  sizes: [] as string[],
  sizePrices: [] as string[],
  weight: '',
  width: '',
  height: '',
  length: '',
  variationDimensions: {} as { [key: string]: { weight: number; height: number; width: number; length: number } },
  variationSkus: {} as { [key: string]: string },
  variationImages: {} as { [key: string]: string },
  variationStock: {} as { [key: string]: string },
  fragranceIcon: '',
  is_enabled: true,
  showFragrance: false,
  isMarketingKit: false,
  isOneTimePurchase: false,
  isAdhesionKit: false,
});

const AdminProducts: React.FC<AdminProductsProps> = ({
  products, categories, onAddProduct, onUpdateProduct, onDeleteProduct, onUpdateCategories, setErrorMessage, setSuccessMessage, onLoadUsers, onRefreshProducts
}) => {
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productFormTab, setProductFormTab] = useState<'info' | 'sizes' | 'tech' | 'fiscal' | 'seo'>('info');
  const [productForm, setProductForm] = useState(createEmptyProductForm);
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
        .from('SB2B-images')
        .upload(path, compressed, { contentType: file.type, upsert: true });
      if (error) throw error;
      const { data: urlData } = supabase.storage.from('SB2B-images').getPublicUrl(path);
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
          .from('SB2B-images')
          .upload(`products/${fileName}`, compressedBlob, {
            contentType: 'image/webp'
          });

        if (error) throw error;

        // 3. Get Public URL
        const { data: { publicUrl } } = supabase.storage
          .from('SB2B-images')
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
    const parsedPrice = parseFloat(productForm.price) || 0;
    const parsedCompareAt = productForm.compareAtPrice ? parseFloat(productForm.compareAtPrice) : undefined;
    const parsedCost = productForm.costPrice ? parseFloat(productForm.costPrice) : undefined;
    const parsedCustomComm = productForm.customCommissionPercent !== '' ? parseFloat(productForm.customCommissionPercent) : undefined;
    const parsedTags = productForm.tagsStr
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    const parsedVariationLabels = productForm.variationLabelsStr
      .split(',')
      .map(t => t.trim())
      .filter(Boolean);
    const parsedAttributes: ProductAttribute[] = productForm.attributes
      .map(a => ({ key: a.key.trim(), value: a.value.trim() }))
      .filter(a => a.key && a.value);
    const parsedWholesale: WholesaleTier[] = productForm.wholesaleTiers
      .map(t => ({ minQty: parseInt(t.minQty, 10) || 0, price: parseFloat(t.price) || 0 }))
      .filter(t => t.minQty >= 2 && t.price > 0)
      .sort((a, b) => a.minQty - b.minQty);
    const parsedKitItems: KitItem[] = productForm.kitItems
      .map(k => ({ productId: k.productId, quantity: parseInt(k.quantity, 10) || 1 }))
      .filter(k => Boolean(k.productId) && k.quantity >= 1);

    const data: Product = {
      id: editingProduct ? editingProduct.id : `p_${Date.now()}`,
      productType: productForm.productType,
      brand: productForm.brand.trim() || undefined,
      gtinEan: productForm.gtinEan.trim() || undefined,
      shortDescription: productForm.shortDescription.trim() || undefined,
      tags: parsedTags,
      variationLabels: parsedVariationLabels,
      attributes: parsedAttributes,
      customBadge: productForm.customBadge.trim() || undefined,
      compareAtPrice: parsedCompareAt && parsedCompareAt > 0 ? parsedCompareAt : undefined,
      costPrice: parsedCost !== undefined && !isNaN(parsedCost) ? parsedCost : undefined,
      commissionable: productForm.commissionable && !productForm.isAdhesionKit && !productForm.isMarketingKit,
      customCommissionPercent: parsedCustomComm !== undefined && !isNaN(parsedCustomComm) ? parsedCustomComm : undefined,
      cest: productForm.cest.trim() || undefined,
      originCode: parseInt(productForm.originCode, 10) || 0,
      unitOfMeasure: productForm.unitOfMeasure || 'UN',
      minOrderQty: Math.max(1, parseInt(productForm.minOrderQty, 10) || 1),
      maxOrderQty: productForm.maxOrderQty ? parseInt(productForm.maxOrderQty, 10) : undefined,
      wholesaleTiers: parsedWholesale,
      trackStock: productForm.trackStock,
      allowBackorder: productForm.allowBackorder,
      minStockAlert: Math.max(0, parseInt(productForm.minStockAlert, 10) || 0),
      handlingDays: Math.max(0, parseInt(productForm.handlingDays, 10) || 0),
      requiresShipping: productForm.productType === 'DIGITAL' || productForm.productType === 'SERVICE' ? false : productForm.requiresShipping,
      freeShipping: productForm.freeShipping,
      digitalFileUrl: productForm.digitalFileUrl.trim() || undefined,
      kitItems: parsedKitItems,
      videoUrl: productForm.videoUrl.trim() || undefined,
      slug: productForm.slug.trim() ? slugifyProduct(productForm.slug) : undefined,
      seoTitle: productForm.seoTitle.trim() || undefined,
      seoDescription: productForm.seoDescription.trim() || undefined,
      isFeatured: productForm.isFeatured,
      displayOrder: parseInt(productForm.displayOrder, 10) || 0,
      sku: productForm.sku,
      ncm: productForm.ncm,
      cfop: productForm.cfop,
      cstCsosn: productForm.cstCsosn,
      name: productForm.name,
      description: productForm.description,
      usageInstructions: productForm.usageInstructions,
      importantInfo: productForm.importantInfo,
      includedItems: productForm.includedItems,
      price: parsedPrice,
      categoryId: productForm.categoryId,
      subCategoryId: productForm.subCategoryId || undefined,
      images: productForm.images.length > 0 ? productForm.images : ['https://placehold.co/400'],
      stock: parseInt(productForm.stock, 10) || 0,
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
      showFragrance: productForm.showFragrance,
      isMarketingKit: productForm.isMarketingKit,
      isOneTimePurchase: productForm.isOneTimePurchase,
      isAdhesionKit: productForm.isAdhesionKit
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
              .from('SB2B-images')
              .upload(`products/${fileName}`, blob, { contentType: 'image/jpeg' });

            if (error) throw error;

            const { data: { publicUrl } } = supabase.storage
              .from('SB2B-images')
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
            .from('SB2B-images')
            .upload(`branding/migrated_logo_${Date.now()}.jpg`, blob, { contentType: 'image/jpeg' });
          if (!error) {
            const { data: { publicUrl } } = supabase.storage.from('SB2B-images').getPublicUrl(data.path);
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
                .from('SB2B-images')
                .upload(`banners/migrated_banner_${idx}_${Date.now()}.jpg`, blob, { contentType: 'image/jpeg' });
              if (!error) {
                const { data: { publicUrl } } = supabase.storage.from('SB2B-images').getPublicUrl(data.path);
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
                    onClick={() => { setEditingProduct(null); setProductForm(createEmptyProductForm()); setProductFormTab('info'); setShowAddProduct(true); }}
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
                    <div className="px-6 py-3 bg-white border-b border-slate-100 flex gap-2 overflow-x-auto scrollbar-hide">
                      {[
                        { id: 'info', label: '1. Básico', icon: <ClipboardList size={14} /> },
                        { id: 'sizes', label: '2. Variações & Ficha', icon: <Layers size={14} /> },
                        { id: 'tech', label: '3. Logística & B2B', icon: <Truck size={14} /> },
                        { id: 'fiscal', label: '4. Fiscal & Comissão', icon: <FileText size={14} /> },
                        { id: 'seo', label: '5. Vitrine & SEO', icon: <Globe size={14} /> }
                      ].map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setProductFormTab(tab.id as any)}
                          className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all whitespace-nowrap ${
                            productFormTab === tab.id
                              ? 'bg-[#ebf3fe] text-[#002b5c] shadow-sm border border-blue-200/60'
                              : 'text-slate-400 hover:text-[#002b5c] hover:bg-slate-50'
                          }`}
                        >
                          {tab.icon}
                          {tab.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex-1 overflow-y-auto bg-slate-50/70 p-4 md:p-5 space-y-4">
                      {productFormTab === 'info' && (
                        <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-200">
                          {/* Tipo do Produto */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-2.5">
                            <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block">Tipo de Produto</label>
                            <div className="flex flex-wrap gap-2">
                              {(Object.keys(PRODUCT_TYPE_LABELS) as ProductType[]).map(pt => (
                                <button
                                  key={pt}
                                  type="button"
                                  onClick={() => setProductForm(prev => ({
                                    ...prev,
                                    productType: pt,
                                    requiresShipping: pt === 'DIGITAL' || pt === 'SERVICE' ? false : true,
                                  }))}
                                  className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                                    productForm.productType === pt
                                      ? 'bg-[#002b5c] text-white border-[#002b5c] shadow-sm'
                                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                  }`}
                                >
                                  {PRODUCT_TYPE_LABELS[pt]}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Identificação & Preço */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div className="md:col-span-2 space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Nome Comercial *</label>
                                <input required placeholder="Ex: Camiseta Oversized Algodão Premium" value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Marca / Fabricante</label>
                                <input placeholder="Ex: Nike, Samsung, Própria" value={productForm.brand} onChange={e => setProductForm({ ...productForm, brand: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:border-[#002b5c] focus:bg-white transition-all" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">SKU</label>
                                <input placeholder="SKU-001" value={productForm.sku} onChange={e => setProductForm({ ...productForm, sku: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-bold text-xs outline-none uppercase focus:bg-white focus:border-[#002b5c] transition-all" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Código de Barras (EAN / GTIN)</label>
                                <input placeholder="7890000000000" value={productForm.gtinEan} onChange={e => setProductForm({ ...productForm, gtinEan: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-mono font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c] transition-all" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Categoria *</label>
                                <div className="relative">
                                  <select required value={productForm.categoryId} onChange={e => setProductForm({ ...productForm, categoryId: e.target.value, subCategoryId: '' })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-bold text-xs appearance-none cursor-pointer outline-none focus:bg-white focus:border-[#002b5c] transition-all">
                                    <option value="">Selecione...</option>
                                    {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                                  </select>
                                  <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={14} />
                                </div>
                              </div>
                            </div>

                            {(() => {
                              const selectedCat = categories.find(c => c.id === productForm.categoryId);
                              const subCats = selectedCat?.subCategories ? [...selectedCat.subCategories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) : [];
                              if (!subCats || subCats.length === 0) return null;
                              return (
                                <div className="space-y-1.5">
                                  <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Subcategoria / Linha</label>
                                  <div className="flex gap-2 flex-wrap">
                                    {subCats.map(sc => (
                                      <button key={sc.id} type="button" onClick={() => setProductForm({ ...productForm, subCategoryId: sc.id })} className={`px-3.5 py-1.5 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all border ${productForm.subCategoryId === sc.id ? 'bg-[#002b5c] text-white border-[#002b5c] shadow-sm' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'}`}>{sc.name}</button>
                                    ))}
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Preços, Custo, Margem e Estoque */}
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-[#002b5c] tracking-widest block ml-1">Preço de Venda (R$) *</label>
                                <input required type="number" step="0.01" min="0" value={productForm.price} onChange={e => setProductForm({ ...productForm, price: e.target.value })} className="w-full bg-blue-50/40 border border-blue-200 px-3 py-2 rounded-xl font-black text-xs text-[#002b5c] outline-none focus:bg-white focus:border-[#002b5c]" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Preço "De" (Riscado)</label>
                                <input type="number" step="0.01" min="0" placeholder="Opcional" value={productForm.compareAtPrice} onChange={e => setProductForm({ ...productForm, compareAtPrice: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c]" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Preço de Custo (Admin)</label>
                                <input type="number" step="0.01" min="0" placeholder="Opcional" value={productForm.costPrice} onChange={e => setProductForm({ ...productForm, costPrice: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c]" />
                                {(() => {
                                  const p = parseFloat(productForm.price);
                                  const c = parseFloat(productForm.costPrice);
                                  if (!isNaN(p) && p > 0 && !isNaN(c) && c > 0) {
                                    const margin = ((p - c) / p) * 100;
                                    return <p className={`text-[9px] font-black ml-1 ${margin >= 30 ? 'text-emerald-600' : margin >= 10 ? 'text-amber-600' : 'text-red-600'}`}>Margem bruta: {margin.toFixed(1)}%</p>;
                                  }
                                  return null;
                                })()}
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Estoque Geral</label>
                                <input type="number" min="0" placeholder="0" value={productForm.stock} onChange={e => setProductForm({ ...productForm, stock: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-bold text-xs outline-none focus:bg-white focus:border-[#002b5c]" />
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-6 pt-2">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.is_enabled} onChange={e => setProductForm({ ...productForm, is_enabled: e.target.checked })} className="accent-[#002b5c] w-4 h-4" />
                                <span className="text-[10px] font-black uppercase text-slate-700">Produto Ativo na Loja</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.isFeatured} onChange={e => setProductForm({ ...productForm, isFeatured: e.target.checked })} className="accent-amber-500 w-4 h-4" />
                                <span className="text-[10px] font-black uppercase text-amber-700 flex items-center gap-1"><Star size={12} /> Destaque na Vitrine</span>
                              </label>
                            </div>
                          </div>

                          {/* Conteúdo & Descrições */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3">
                            <div className="space-y-1">
                              <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Resumo Curto (Card / WhatsApp)</label>
                              <input placeholder="Uma frase direta destacando o principal benefício do produto..." value={productForm.shortDescription} onChange={e => setProductForm({ ...productForm, shortDescription: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:bg-white focus:border-[#002b5c]" />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Descrição Comercial *</label>
                                <textarea required value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-20" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Modo de Uso / Cuidados</label>
                                <textarea value={productForm.usageInstructions} onChange={e => setProductForm({ ...productForm, usageInstructions: e.target.value })} rows={3} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-20" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Informações Importantes / Garantia</label>
                                <textarea value={productForm.importantInfo} onChange={e => setProductForm({ ...productForm, importantInfo: e.target.value })} rows={2} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest block ml-1">Itens Inclusos na Embalagem</label>
                                <textarea value={productForm.includedItems} onChange={e => setProductForm({ ...productForm, includedItems: e.target.value })} rows={2} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:bg-white focus:border-[#002b5c] resize-none h-16" />
                              </div>
                            </div>
                          </div>

                          {/* Produto Digital ou Kit */}
                          {productForm.productType === 'DIGITAL' && (
                            <div className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-200 space-y-2">
                              <label className="text-[9px] font-black uppercase text-emerald-800 tracking-widest block">URL do Arquivo / Acesso Digital (liberado após pagamento)</label>
                              <input type="url" placeholder="https://..." value={productForm.digitalFileUrl} onChange={e => setProductForm({ ...productForm, digitalFileUrl: e.target.value })} className="w-full bg-white border border-emerald-200 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:border-emerald-600" />
                            </div>
                          )}

                          {productForm.productType === 'KIT' && (
                            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3">
                              <div className="flex items-center justify-between">
                                <div>
                                  <label className="text-[10px] font-black uppercase text-[#002b5c] tracking-widest block">Composição do Kit / Combo</label>
                                  <p className="text-[10px] text-slate-400">Defina os produtos individuais que compõem este kit.</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setProductForm(prev => ({ ...prev, kitItems: [...prev.kitItems, { productId: '', quantity: '1' }] }))}
                                  className="px-3 py-1.5 rounded-lg bg-[#002b5c] text-white text-[10px] font-black uppercase flex items-center gap-1"
                                >
                                  <Plus size={12} /> Item
                                </button>
                              </div>
                              {productForm.kitItems.map((ki, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                  <select
                                    value={ki.productId}
                                    onChange={e => {
                                      const next = [...productForm.kitItems];
                                      next[idx] = { ...next[idx], productId: e.target.value };
                                      setProductForm({ ...productForm, kitItems: next });
                                    }}
                                    className="flex-1 bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold"
                                  >
                                    <option value="">Selecione um produto...</option>
                                    {products.filter(pr => pr.id !== editingProduct?.id).map(pr => (
                                      <option key={pr.id} value={pr.id}>{pr.name}</option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    min="1"
                                    value={ki.quantity}
                                    onChange={e => {
                                      const next = [...productForm.kitItems];
                                      next[idx] = { ...next[idx], quantity: e.target.value };
                                      setProductForm({ ...productForm, kitItems: next });
                                    }}
                                    className="w-20 bg-slate-50 border border-slate-200 px-2.5 py-2 rounded-xl text-xs font-bold text-center"
                                  />
                                  <button type="button" onClick={() => setProductForm({ ...productForm, kitItems: productForm.kitItems.filter((_, i) => i !== idx) })} className="p-2 text-red-500 hover:bg-red-50 rounded-lg">
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Galeria e Vídeo */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3">
                            <label className="text-[10px] font-black uppercase text-slate-400 tracking-widest block">Galeria de Imagens (Até 5)</label>
                            <div className="grid grid-cols-4 md:grid-cols-6 gap-3">
                              {productForm.images.map((img, idx) => (
                                <div key={idx} className="relative aspect-square bg-slate-50 border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                                  <img src={img} className="w-full h-full object-contain" />
                                  <button type="button" onClick={() => handleRemoveProductImage(idx)} className="absolute top-1.5 right-1.5 p-1 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-all"><X size={11} /></button>
                                </div>
                              ))}
                              {productForm.images.length < 5 && (
                                <label className="aspect-square bg-slate-50 border-2 border-dashed border-slate-200 p-4 rounded-2xl flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-[#002b5c] hover:bg-white transition-all">
                                  <input type="file" accept="image/*" className="hidden" onChange={handleProductImageUpload} />
                                  <Upload size={18} className="text-slate-400" />
                                  <span className="text-[9px] font-bold text-slate-400">Enviar</span>
                                </label>
                              )}
                            </div>
                            <div className="pt-2 border-t border-slate-100 space-y-1">
                              <label className="text-[9px] font-black uppercase text-slate-400 tracking-widest flex items-center gap-1 ml-1">
                                <PlayCircle size={12} /> Vídeo Demonstrativo (YouTube, Vimeo ou MP4)
                              </label>
                              <input type="url" placeholder="https://www.youtube.com/watch?v=..." value={productForm.videoUrl} onChange={e => setProductForm({ ...productForm, videoUrl: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:bg-white focus:border-[#002b5c]" />
                            </div>
                          </div>
                        </div>
                      )}

                      {productFormTab === 'tech' && (
                        <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-200">
                          {/* Logística e Estoque */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-4">
                            <h4 className="text-xs font-black uppercase tracking-wider text-[#002b5c]">Envio & Controle de Estoque</h4>
                            <div className="flex flex-wrap gap-5">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.requiresShipping} onChange={e => setProductForm({ ...productForm, requiresShipping: e.target.checked })} className="accent-[#002b5c] w-4 h-4" />
                                <span className="text-xs font-bold text-slate-700">Exige Envio Físico (Frete)</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.freeShipping} onChange={e => setProductForm({ ...productForm, freeShipping: e.target.checked })} className="accent-emerald-600 w-4 h-4" />
                                <span className="text-xs font-bold text-emerald-700">Frete Grátis neste Produto</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.trackStock} onChange={e => setProductForm({ ...productForm, trackStock: e.target.checked })} className="accent-[#002b5c] w-4 h-4" />
                                <span className="text-xs font-bold text-slate-700">Controlar Estoque</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.allowBackorder} onChange={e => setProductForm({ ...productForm, allowBackorder: e.target.checked })} className="accent-amber-600 w-4 h-4" />
                                <span className="text-xs font-bold text-amber-700">Vender sob Encomenda (Estoque 0)</span>
                              </label>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Alerta Estoque Baixo</label>
                                <input type="number" min="0" value={productForm.minStockAlert} onChange={e => setProductForm({ ...productForm, minStockAlert: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Prazo Preparo (dias)</label>
                                <input type="number" min="0" value={productForm.handlingDays} onChange={e => setProductForm({ ...productForm, handlingDays: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Qtd. Mínima Pedido</label>
                                <input type="number" min="1" value={productForm.minOrderQty} onChange={e => setProductForm({ ...productForm, minOrderQty: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Qtd. Máxima Pedido</label>
                                <input type="number" min="1" placeholder="Sem limite" value={productForm.maxOrderQty} onChange={e => setProductForm({ ...productForm, maxOrderQty: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                              </div>
                            </div>

                            {productForm.requiresShipping && (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Peso Bruto (kg)</label>
                                  <input type="number" step="0.001" value={productForm.weight} onChange={e => setProductForm({ ...productForm, weight: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Largura (cm)</label>
                                  <input type="number" value={productForm.width} onChange={e => setProductForm({ ...productForm, width: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Altura (cm)</label>
                                  <input type="number" value={productForm.height} onChange={e => setProductForm({ ...productForm, height: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                                </div>
                                <div className="space-y-1">
                                  <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Comprimento (cm)</label>
                                  <input type="number" value={productForm.length} onChange={e => setProductForm({ ...productForm, length: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Preço Progressivo / Atacado B2B */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3">
                            <div className="flex items-center justify-between">
                              <div>
                                <h4 className="text-xs font-black uppercase tracking-wider text-emerald-700">Tabela de Preço Atacado (B2B Progressivo)</h4>
                                <p className="text-[10px] text-slate-400">Defina faixas de desconto por quantidade comprada (ex.: 10+ un = R$ 39,90).</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setProductForm(prev => ({ ...prev, wholesaleTiers: [...prev.wholesaleTiers, { minQty: '10', price: '' }] }))}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black uppercase flex items-center gap-1"
                              >
                                <Plus size={12} /> Faixa
                              </button>
                            </div>
                            {productForm.wholesaleTiers.length === 0 ? (
                              <p className="text-xs text-slate-400 italic">Nenhuma faixa de atacado configurada.</p>
                            ) : (
                              <div className="space-y-2">
                                {productForm.wholesaleTiers.map((tier, idx) => (
                                  <div key={idx} className="flex items-center gap-2">
                                    <span className="text-[10px] font-bold text-slate-500">A partir de</span>
                                    <input
                                      type="number"
                                      min="2"
                                      value={tier.minQty}
                                      onChange={e => {
                                        const next = [...productForm.wholesaleTiers];
                                        next[idx] = { ...next[idx], minQty: e.target.value };
                                        setProductForm({ ...productForm, wholesaleTiers: next });
                                      }}
                                      className="w-24 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg text-xs font-bold"
                                    />
                                    <span className="text-[10px] font-bold text-slate-500">un → R$</span>
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      placeholder="0.00"
                                      value={tier.price}
                                      onChange={e => {
                                        const next = [...productForm.wholesaleTiers];
                                        next[idx] = { ...next[idx], price: e.target.value };
                                        setProductForm({ ...productForm, wholesaleTiers: next });
                                      }}
                                      className="w-28 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg text-xs font-black text-emerald-700"
                                    />
                                    <span className="text-[10px] text-slate-400">/ un</span>
                                    <button
                                      type="button"
                                      onClick={() => setProductForm({ ...productForm, wholesaleTiers: productForm.wholesaleTiers.filter((_, i) => i !== idx) })}
                                      className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg ml-auto"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {productFormTab === 'fiscal' && (
                        <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-200">
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3">
                            <h4 className="text-xs font-black uppercase tracking-wider text-[#002b5c]">Dados Fiscais (NF-e / Bling)</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">NCM</label>
                                <input placeholder="0000.00.00" value={productForm.ncm} onChange={e => setProductForm({ ...productForm, ncm: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-mono font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">CEST (Subst. Tributária)</label>
                                <input placeholder="00.000.00" value={productForm.cest} onChange={e => setProductForm({ ...productForm, cest: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-mono font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Unidade Comercial</label>
                                <select value={productForm.unitOfMeasure} onChange={e => setProductForm({ ...productForm, unitOfMeasure: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold">
                                  {UNIT_OPTIONS.map(u => <option key={u} value={u}>{u}</option>)}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">CFOP</label>
                                <input placeholder="5102" value={productForm.cfop} onChange={e => setProductForm({ ...productForm, cfop: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-mono font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">CST / CSOSN</label>
                                <input placeholder="102" value={productForm.cstCsosn} onChange={e => setProductForm({ ...productForm, cstCsosn: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-mono font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Origem da Mercadoria</label>
                                <select value={productForm.originCode} onChange={e => setProductForm({ ...productForm, originCode: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold">
                                  {ORIGIN_OPTIONS.map(o => <option key={o.code} value={String(o.code)}>{o.label}</option>)}
                                </select>
                              </div>
                            </div>
                          </div>

                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-4">
                            <h4 className="text-xs font-black uppercase tracking-wider text-emerald-700">Regras de Comissão & Kits Especiais</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={productForm.commissionable && !productForm.isAdhesionKit && !productForm.isMarketingKit}
                                  disabled={productForm.isAdhesionKit || productForm.isMarketingKit}
                                  onChange={e => setProductForm({ ...productForm, commissionable: e.target.checked })}
                                  className="mt-0.5 accent-emerald-600 w-4 h-4"
                                />
                                <div>
                                  <div className="text-xs font-black text-emerald-900">Produto Comissionável</div>
                                  <div className="text-[10px] text-emerald-800/80">Desmarque para itens sem comissão para afiliados/gestores.</div>
                                </div>
                              </label>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">% Comissão Customizada (Opcional)</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max="100"
                                  placeholder="Padrão das Regras Globais"
                                  value={productForm.customCommissionPercent}
                                  onChange={e => setProductForm({ ...productForm, customCommissionPercent: e.target.value })}
                                  className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold"
                                />
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-5 pt-3 border-t border-slate-100">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.isAdhesionKit} onChange={e => setProductForm({ ...productForm, isAdhesionKit: e.target.checked })} className="accent-emerald-600 w-4 h-4" />
                                <span className="text-xs font-bold text-slate-700">Kit de Adesão (Pré-Cadastro)</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.isMarketingKit} onChange={e => setProductForm({ ...productForm, isMarketingKit: e.target.checked })} className="accent-[#002b5c] w-4 h-4" />
                                <span className="text-xs font-bold text-slate-700">Kit de Lançamento / Divulgação</span>
                              </label>
                              {productForm.isMarketingKit && (
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input type="checkbox" checked={productForm.isOneTimePurchase} onChange={e => setProductForm({ ...productForm, isOneTimePurchase: e.target.checked })} className="accent-amber-600 w-4 h-4" />
                                  <span className="text-xs font-bold text-amber-700">Compra Única (1 por afiliado)</span>
                                </label>
                              )}
                            </div>

                            {(!productForm.commissionable || productForm.isMarketingKit || productForm.isAdhesionKit) && (
                              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5">
                                <Info size={15} className="text-amber-600 shrink-0 mt-0.5" />
                                <p className="text-[11px] text-amber-900 font-medium">
                                  Este produto está configurado como <strong>não comissionável</strong> (100% da venda fica na loja, sem gerar comissões para afiliados ou gestores).
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {productFormTab === 'seo' && (
                        <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-200">
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3">
                            <h4 className="text-xs font-black uppercase tracking-wider text-[#002b5c]">Vitrine, Selos & Busca</h4>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Selo Personalizado no Card</label>
                                <input placeholder="Ex: Bivolt, 100% Algodão, Vegano" value={productForm.customBadge} onChange={e => setProductForm({ ...productForm, customBadge: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Tags de Busca (vírgula)</label>
                                <input placeholder="lançamento, promoção, premium" value={productForm.tagsStr} onChange={e => setProductForm({ ...productForm, tagsStr: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Ordem na Vitrine</label>
                                <input type="number" value={productForm.displayOrder} onChange={e => setProductForm({ ...productForm, displayOrder: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold" />
                              </div>
                            </div>
                          </div>

                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3">
                            <div className="flex items-center justify-between">
                              <h4 className="text-xs font-black uppercase tracking-wider text-[#002b5c]">SEO (Google & WhatsApp)</h4>
                              <button
                                type="button"
                                onClick={() => setProductForm(prev => ({ ...prev, slug: slugifyProduct(prev.name) }))}
                                className="text-[10px] font-black text-[#002b5c] hover:underline"
                              >
                                Gerar slug do nome
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">URL Amigável (Slug)</label>
                                <input placeholder="camiseta-oversized-preta" value={productForm.slug} onChange={e => setProductForm({ ...productForm, slug: slugifyProduct(e.target.value) })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-mono font-bold" />
                              </div>
                              <div className="space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Título SEO</label>
                                <input placeholder="Título exibido no Google" value={productForm.seoTitle} onChange={e => setProductForm({ ...productForm, seoTitle: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold" />
                              </div>
                              <div className="sm:col-span-2 space-y-1">
                                <label className="text-[9px] font-black uppercase text-slate-400 block ml-1">Descrição SEO (Meta Description)</label>
                                <textarea rows={2} placeholder="Resumo até 160 caracteres para resultados de busca..." value={productForm.seoDescription} onChange={e => setProductForm({ ...productForm, seoDescription: e.target.value })} className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold resize-none" />
                              </div>
                            </div>
                          </div>

                          {/* Ilustração opcional do topo do card */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <div>
                                <label className="text-[10px] font-black uppercase text-slate-700 block">Ícone / Ilustração Opcional no Card</label>
                                <p className="text-[10px] text-slate-400">Opcional — útil para ícones de aroma, sabor ou selo gráfico.</p>
                              </div>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={productForm.showFragrance} onChange={e => setProductForm({ ...productForm, showFragrance: e.target.checked })} className="accent-[#002b5c] w-4 h-4" />
                                <span className="text-[10px] font-bold text-slate-600">Exibir no Card</span>
                              </label>
                            </div>
                            <div className="flex gap-2 items-center">
                              <input type="text" placeholder="URL da imagem..." value={productForm.fragranceIcon} onChange={e => setProductForm({ ...productForm, fragranceIcon: e.target.value })} className="flex-1 bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-semibold" />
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
                                      const path = `products/icon_${Date.now()}.${ext}`;
                                      const { error } = await supabase.storage.from('SB2B-images').upload(path, compressed, { contentType: file.type, upsert: true });
                                      if (error) throw error;
                                      const { data: urlData } = supabase.storage.from('SB2B-images').getPublicUrl(path);
                                      setProductForm({ ...productForm, fragranceIcon: urlData.publicUrl });
                                    } catch {
                                      alert('Erro ao fazer upload do ícone.');
                                    }
                                  }}
                                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                                />
                                <button type="button" className="px-3.5 py-2 bg-[#002b5c] text-white rounded-xl text-[10px] font-black uppercase flex items-center gap-1.5">
                                  <Upload size={13} /> Upload
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {productFormTab === 'sizes' && <div className="space-y-4 animate-in slide-in-from-bottom-2 duration-200">
                        {/* Eixos de Variação */}
                        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-2">
                          <label className="text-[9px] font-black uppercase text-[#002b5c] tracking-widest block">Nome do(s) Eixo(s) de Variação</label>
                          <input
                            placeholder="Ex: Cor, Tamanho  |  Voltagem, Capacidade  |  Sabor, Peso"
                            value={productForm.variationLabelsStr}
                            onChange={e => setProductForm({ ...productForm, variationLabelsStr: e.target.value })}
                            className="w-full bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-[#002b5c]"
                          />
                        </div>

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
                          {/* Ficha Técnica Dinâmica (Atributos Chave-Valor) */}
                          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 space-y-3 mt-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <h4 className="text-xs font-black uppercase tracking-wider text-[#002b5c]">Ficha Técnica / Atributos Dinâmicos</h4>
                                <p className="text-[10px] text-slate-400">Ex.: Material → Algodão 100% | Voltagem → Bivolt | Garantia → 12 meses</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => setProductForm(prev => ({ ...prev, attributes: [...prev.attributes, { key: '', value: '' }] }))}
                                className="px-3 py-1.5 rounded-lg bg-[#002b5c] text-white text-[10px] font-black uppercase flex items-center gap-1"
                              >
                                <Plus size={12} /> Atributo
                              </button>
                            </div>
                            {productForm.attributes.length === 0 ? (
                              <p className="text-xs text-slate-400 italic">Nenhum atributo técnico cadastrado.</p>
                            ) : (
                              <div className="space-y-2">
                                {productForm.attributes.map((attr, idx) => (
                                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                    <input
                                      placeholder="Característica (ex: Material)"
                                      value={attr.key}
                                      onChange={e => {
                                        const next = [...productForm.attributes];
                                        next[idx] = { ...next[idx], key: e.target.value };
                                        setProductForm({ ...productForm, attributes: next });
                                      }}
                                      className="col-span-5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold"
                                    />
                                    <input
                                      placeholder="Valor (ex: Algodão 100%)"
                                      value={attr.value}
                                      onChange={e => {
                                        const next = [...productForm.attributes];
                                        next[idx] = { ...next[idx], value: e.target.value };
                                        setProductForm({ ...productForm, attributes: next });
                                      }}
                                      className="col-span-6 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => setProductForm({ ...productForm, attributes: productForm.attributes.filter((_, i) => i !== idx) })}
                                      className="col-span-1 p-1.5 text-red-500 hover:bg-red-50 rounded-lg flex justify-center"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                      </div>}
                    </div>
                    <div className="p-4 border-t border-slate-100 bg-white flex flex-wrap gap-3 justify-between items-center">
                      <button type="button" onClick={() => { setShowAddProduct(false); setProductFormTab('info'); }} className="px-4 py-2.5 text-slate-400 font-black uppercase text-[10px] hover:text-red-500 transition-colors">Descartar</button>
                      <div className="flex items-center gap-2">
                        {(() => {
                          const order: Array<'info' | 'sizes' | 'tech' | 'fiscal' | 'seo'> = ['info', 'sizes', 'tech', 'fiscal', 'seo'];
                          const idx = order.indexOf(productFormTab);
                          return (
                            <>
                              {idx > 0 && (
                                <button type="button" onClick={() => setProductFormTab(order[idx - 1])} className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-black uppercase text-[10px] hover:bg-slate-100 transition-all">Voltar</button>
                              )}
                              {idx < order.length - 1 && (
                                <button type="button" onClick={() => setProductFormTab(order[idx + 1])} className="px-4 py-2.5 bg-[#002b5c] text-white rounded-xl font-black uppercase text-[10px] shadow hover:brightness-110 transition-all">Próximo</button>
                              )}
                              <button type="submit" className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black uppercase text-[10px] tracking-widest shadow transition-all active:scale-95 flex items-center gap-1.5">
                                <Save size={13} /> {editingProduct ? 'Salvar Alterações' : 'Cadastrar Produto'}
                              </button>
                            </>
                          );
                        })()}
                      </div>
                    </div>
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
                                      {p.brand && (
                                        <span className="px-1.5 py-0.5 text-[8px] font-black uppercase rounded bg-slate-100 text-slate-700 border border-slate-200">{p.brand}</span>
                                      )}
                                      {p.productType && p.productType !== 'SIMPLE' && (
                                        <span className="px-1.5 py-0.5 text-[8px] font-black uppercase rounded bg-sky-50 text-[#002b5c] border border-sky-200">{PRODUCT_TYPE_LABELS[p.productType]}</span>
                                      )}
                                      {p.customBadge && (
                                        <span className="px-1.5 py-0.5 text-[8px] font-black uppercase rounded bg-emerald-50 text-emerald-700 border border-emerald-200">{p.customBadge}</span>
                                      )}
                                      {p.isFeatured && (
                                        <span className="px-1.5 py-0.5 text-[8px] font-black uppercase rounded bg-amber-50 text-amber-700 border border-amber-200">Destaque</span>
                                      )}
                                      {p.commissionable === false && !p.isAdhesionKit && !p.isMarketingKit && (
                                        <span className="px-1.5 py-0.5 text-[8px] font-bold uppercase rounded bg-amber-100 text-amber-800 border border-amber-200">Sem Comissão</span>
                                      )}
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
                                {(() => {
                                  const varEntries = p.variationStock ? Object.values(p.variationStock) : [];
                                  if (varEntries.length === 0) {
                                    return (
                                      <div className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                                        <p className="font-bold text-xs text-slate-500">Ilimitado</p>
                                      </div>
                                    );
                                  }
                                  const totalVarStock = varEntries.reduce((sum, v) => sum + Number(v || 0), 0);
                                  return (
                                    <div className="flex items-center gap-2">
                                      <span className={`w-2 h-2 rounded-full ${totalVarStock > 10 ? 'bg-emerald-500' : totalVarStock > 0 ? 'bg-amber-500' : 'bg-red-500'}`}></span>
                                      <p className="font-black">{totalVarStock} un</p>
                                    </div>
                                  );
                                })()}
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
                                    setProductForm({
                                      ...createEmptyProductForm(),
                                      productType: p.productType || 'SIMPLE',
                                      name: p.name || '',
                                      brand: p.brand || '',
                                      sku: p.sku || '',
                                      gtinEan: p.gtinEan || '',
                                      ncm: p.ncm || '',
                                      cest: p.cest || '',
                                      originCode: String(p.originCode ?? 0),
                                      unitOfMeasure: p.unitOfMeasure || 'UN',
                                      cfop: p.cfop || '',
                                      cstCsosn: p.cstCsosn || '',
                                      shortDescription: p.shortDescription || '',
                                      description: p.description || '',
                                      usageInstructions: p.usageInstructions || '',
                                      importantInfo: p.importantInfo || '',
                                      includedItems: p.includedItems || '',
                                      price: p.price.toString(),
                                      compareAtPrice: p.compareAtPrice ? p.compareAtPrice.toString() : '',
                                      costPrice: p.costPrice !== undefined ? p.costPrice.toString() : '',
                                      commissionable: p.commissionable ?? true,
                                      customCommissionPercent: p.customCommissionPercent !== undefined ? p.customCommissionPercent.toString() : '',
                                      categoryId: p.categoryId || '',
                                      subCategoryId: p.subCategoryId || '',
                                      images: p.images || [],
                                      videoUrl: p.videoUrl || '',
                                      stock: p.stock.toString(),
                                      trackStock: p.trackStock ?? true,
                                      allowBackorder: p.allowBackorder ?? false,
                                      minStockAlert: String(p.minStockAlert ?? 5),
                                      handlingDays: String(p.handlingDays ?? 0),
                                      requiresShipping: p.requiresShipping ?? true,
                                      freeShipping: p.freeShipping ?? false,
                                      digitalFileUrl: p.digitalFileUrl || '',
                                      minOrderQty: String(p.minOrderQty ?? 1),
                                      maxOrderQty: p.maxOrderQty ? String(p.maxOrderQty) : '',
                                      wholesaleTiers: (p.wholesaleTiers || []).map(t => ({ minQty: String(t.minQty), price: String(t.price) })),
                                      kitItems: (p.kitItems || []).map(k => ({ productId: k.productId, quantity: String(k.quantity) })),
                                      variationLabelsStr: (p.variationLabels || []).join(', '),
                                      attributes: p.attributes || [],
                                      tagsStr: (p.tags || []).join(', '),
                                      customBadge: p.customBadge || '',
                                      slug: p.slug || '',
                                      seoTitle: p.seoTitle || '',
                                      seoDescription: p.seoDescription || '',
                                      isFeatured: p.isFeatured ?? false,
                                      displayOrder: String(p.displayOrder ?? 0),
                                      sizes: p.sizes || [],
                                      sizePrices: p.sizePrices ? p.sizePrices.map(sp => sp.toString()) : [],
                                      weight: p.weight?.toString() || '',
                                      width: p.width?.toString() || '',
                                      height: p.height?.toString() || '',
                                      length: p.length?.toString() || '',
                                      variationDimensions: p.variationDimensions || {},
                                      variationSkus: p.variationSkus || {},
                                      variationImages: p.variationImages || {},
                                      variationStock: stockMap,
                                      fragranceIcon: p.fragranceIcon || '',
                                      is_enabled: p.is_enabled !== false,
                                      showFragrance: p.showFragrance ?? false,
                                      isMarketingKit: p.isMarketingKit || false,
                                      isOneTimePurchase: p.isOneTimePurchase || false,
                                      isAdhesionKit: p.isAdhesionKit || false,
                                    });
                                    setProductFormTab('info');
                                    setShowAddProduct(true);
                                  }} className="p-2 text-blue-600 bg-blue-50 rounded-lg"><Edit size={16} /></button>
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

