import React, { useMemo, useState } from 'react';
import {
  Layers, Package, DollarSign, ShoppingBag, Award, Calendar, AlertTriangle, Megaphone, Search
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList
} from 'recharts';
import { Category, Order, Product } from '../../types';
import { formatCurrency } from '../../src/utils/formatters';

interface ReportsProductsTabProps {
  filteredOrders: Order[];
  products: Product[];
  categories: Category[];
  categoryFilter?: string;
}

const MONTH_NAMES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

const getOrderNetValue = (order: Order): number => {
  return Math.max(0, Number(order.total || 0) - Number(order.shippingCost || 0));
};

const formatCompactCurrency = (value: number): string => {
  if (value >= 1000000) return `R$ ${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `R$ ${(value / 1000).toFixed(1)}k`;
  return `R$ ${value.toFixed(0)}`;
};

const formatReportProductName = (rawName: string): string => {
  let name = (rawName || '').trim();
  if (!name) return '';

  if (/kit\s*(?:de\s*)?ades[aã]o\s*[-–:|]?\s*premium/i.test(name)) {
    return 'Kit de adesão';
  }

  name = name.replace(/^limpador\s+multiuso\s+concentrado\s+onbio\s*[-–:|]?\s*/i, '').trim();
  name = name.replace(/^difusor\s+de\s+ambiente\s*(?:onbio\s*)?[-–:|]?\s*/i, '').trim();

  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
};

const getProductStock = (prod?: Product): number => {
  if (!prod) return 0;
  if (prod.variationStock && Object.keys(prod.variationStock).length > 0) {
    return Object.values(prod.variationStock).reduce((sum, v) => sum + Number(v || 0), 0);
  }
  return Number(prod.stock || 0);
};

const getVariantStock = (prod?: Product, sizeLabel?: string, variationLabel?: string): number => {
  if (!prod) return 0;
  if (prod.variationStock && Object.keys(prod.variationStock).length > 0) {
    const candidates = [
      sizeLabel && variationLabel ? `${variationLabel} - ${sizeLabel}` : '',
      sizeLabel && variationLabel ? `${sizeLabel} - ${variationLabel}` : '',
      sizeLabel || '',
      variationLabel || ''
    ].filter(Boolean);

    for (const c of candidates) {
      if (Object.prototype.hasOwnProperty.call(prod.variationStock, c)) {
        return Number(prod.variationStock[c] || 0);
      }
      const matchedKey = Object.keys(prod.variationStock).find(k => k.toLowerCase() === c.toLowerCase());
      if (matchedKey) return Number(prod.variationStock[matchedKey] || 0);
    }
  }
  return getProductStock(prod);
};

export const ReportsProductsTab: React.FC<ReportsProductsTabProps> = ({
  filteredOrders,
  products,
  categories,
  categoryFilter = 'ALL'
}) => {
  const [coverageFactor, setCoverageFactor] = useState<1.5 | 2>(1.5);
  const [productSearch, setProductSearch] = useState('');
  const [onlyWithStockLowSales, setOnlyWithStockLowSales] = useState(false);
  const [matrixSortKey, setMatrixSortKey] = useState<'name' | 'quantity' | 'avgMonthly' | 'minStock'>('quantity');
  const [matrixSortDir, setMatrixSortDir] = useState<'asc' | 'desc'>('desc');
  const [matrixStatusFilter, setMatrixStatusFilter] = useState<'ALL' | 'RESTOCK' | 'OK'>('ALL');

  const {
    categoryRanking,
    topProductsByValue,
    topProductsByQuantity,
    totals,
    monthsList,
    monthlyMatrixRows,
    lowSellingProducts
  } = useMemo(() => {
    const productMap = new Map(products.map(p => [p.id, p]));
    const categoryMap = new Map(categories.map(c => [String(c.id), c.name]));

    const byCategory = new Map<string, { id: string; name: string; netRevenue: number; quantity: number }>();
    const byProduct = new Map<string, {
      id: string;
      name: string;
      categoryName: string;
      netRevenue: number;
      quantity: number;
      stock: number;
      byMonth: Record<string, number>;
    }>();
    const byMatrixVariant = new Map<string, {
      id: string;
      productId: string;
      name: string;
      variantLabel: string;
      categoryName: string;
      netRevenue: number;
      quantity: number;
      stock: number;
      byMonth: Record<string, number>;
    }>();

    const monthKeysSet = new Set<string>();
    let totalNet = 0;
    let totalQty = 0;

    filteredOrders.forEach(o => {
      const orderNet = getOrderNetValue(o);
      const items = o.items || [];
      const itemsGrossSum = items.reduce(
        (sum, it) => sum + Number(it.price || 0) * Number(it.quantity || 0),
        0
      );

      const dt = new Date(o.createdAt);
      const hasValidDate = !Number.isNaN(dt.getTime());
      const monthKey = hasValidDate
        ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
        : '';
      if (monthKey) monthKeysSet.add(monthKey);

      items.forEach(item => {
        const prod = productMap.get(item.productId);
        const catId = prod?.categoryId ? String(prod.categoryId) : 'SEM_CATEGORIA';

        if (categoryFilter !== 'ALL' && catId !== categoryFilter) {
          return;
        }

        const prodName = formatReportProductName(prod?.name || `Produto (${item.productId.slice(0, 8)})`);
        const catName = prod?.categoryId
          ? (categoryMap.get(catId) || 'Sem Categoria')
          : 'Sem Categoria';

        const qty = Number(item.quantity || 0);
        const itemGross = Number(item.price || 0) * qty;
        const itemNet = itemsGrossSum > 0
          ? orderNet * (itemGross / itemsGrossSum)
          : (items.length > 0 ? orderNet / items.length : 0);

        totalNet += itemNet;
        totalQty += qty;

        const catCur = byCategory.get(catId) || { id: catId, name: catName, netRevenue: 0, quantity: 0 };
        catCur.netRevenue += itemNet;
        catCur.quantity += qty;
        byCategory.set(catId, catCur);

        const prodCur = byProduct.get(item.productId) || {
          id: item.productId,
          name: prodName,
          categoryName: catName,
          netRevenue: 0,
          quantity: 0,
          stock: getProductStock(prod),
          byMonth: {}
        };
        prodCur.netRevenue += itemNet;
        prodCur.quantity += qty;
        if (monthKey) {
          prodCur.byMonth[monthKey] = (prodCur.byMonth[monthKey] || 0) + qty;
        }
        byProduct.set(item.productId, prodCur);

        const sizeLabel = (item.selectedSize || '').trim();
        const variationLabel = (item.selectedVariation || '').trim();
        const variantLabel = [sizeLabel, variationLabel].filter(Boolean).join(' • ');
        const matrixKey = `${item.productId}::${sizeLabel.toLowerCase()}::${variationLabel.toLowerCase()}`;

        const matrixCur = byMatrixVariant.get(matrixKey) || {
          id: matrixKey,
          productId: item.productId,
          name: prodName,
          variantLabel,
          categoryName: catName,
          netRevenue: 0,
          quantity: 0,
          stock: getVariantStock(prod, sizeLabel, variationLabel),
          byMonth: {}
        };
        matrixCur.netRevenue += itemNet;
        matrixCur.quantity += qty;
        if (monthKey) {
          matrixCur.byMonth[monthKey] = (matrixCur.byMonth[monthKey] || 0) + qty;
        }
        byMatrixVariant.set(matrixKey, matrixCur);
      });
    });

    const sortedMonths = Array.from(monthKeysSet).sort().map(key => {
      const [yStr, mStr] = key.split('-');
      const mIdx = Math.max(0, Math.min(11, parseInt(mStr, 10) - 1));
      return { key, label: `${MONTH_NAMES[mIdx]}/${yStr.slice(2)}` };
    });

    const monthCount = Math.max(1, sortedMonths.length);
    const sortedCategories = Array.from(byCategory.values()).sort((a, b) => b.netRevenue - a.netRevenue);
    const allSoldProducts = Array.from(byProduct.values());

    // Matriz mês a mês com média mensal e estoque mínimo sugerido (diferenciando tamanho/variação)
    const matrixRows = Array.from(byMatrixVariant.values())
      .map(p => {
        const avgMonthly = Math.round(p.quantity / monthCount);
        const minStock = Math.max(Math.ceil(avgMonthly * 1.5), Math.ceil(avgMonthly * coverageFactor));
        return {
          ...p,
          avgMonthly,
          minStock,
          needsRestock: p.stock < minStock
        };
      })
      .sort((a, b) => b.quantity - a.quantity);

    // Produtos menos vendidos por variação de tamanho (inclui itens do catálogo com 0 vendas no recorte)
    const catalogCandidates: Array<{
      id: string;
      name: string;
      variantLabel: string;
      categoryName: string;
      stock: number;
      quantity: number;
      netRevenue: number;
      avgMonthly: number;
      suggestion: string;
      tone: 'rose' | 'amber' | 'slate';
    }> = [];

    products
      .filter(p => categoryFilter === 'ALL' || String(p.categoryId || '') === categoryFilter)
      .forEach(p => {
        const catName = p.categoryId ? (categoryMap.get(String(p.categoryId)) || 'Sem Categoria') : 'Sem Categoria';
        const formattedName = formatReportProductName(p.name);

        const variantEntries = new Map<string, { sizeLabel: string; variationLabel: string; variantLabel: string }>();
        const sizes = (p.sizes || []).map(s => s.trim()).filter(Boolean);
        const variations = (p.variations || []).map(v => v.trim()).filter(Boolean);

        if (sizes.length > 0 && variations.length > 0) {
          sizes.forEach(sz => {
            variations.forEach(vr => {
              const key = `${p.id}::${sz.toLowerCase()}::${vr.toLowerCase()}`;
              variantEntries.set(key, { sizeLabel: sz, variationLabel: vr, variantLabel: `${sz} • ${vr}` });
            });
          });
        } else if (sizes.length > 0) {
          sizes.forEach(sz => {
            const key = `${p.id}::${sz.toLowerCase()}::`;
            variantEntries.set(key, { sizeLabel: sz, variationLabel: '', variantLabel: sz });
          });
        } else if (variations.length > 0) {
          variations.forEach(vr => {
            const key = `${p.id}::::${vr.toLowerCase()}`;
            variantEntries.set(key, { sizeLabel: '', variationLabel: vr, variantLabel: vr });
          });
        } else if (p.variationStock && Object.keys(p.variationStock).length > 0) {
          Object.keys(p.variationStock).forEach(vKey => {
            const trimmed = vKey.trim();
            if (!trimmed) return;
            const key = `${p.id}::${trimmed.toLowerCase()}::`;
            variantEntries.set(key, { sizeLabel: trimmed, variationLabel: '', variantLabel: trimmed });
          });
        }

        // Garante inclusão de variações vendidas que não estejam mais listadas no catálogo atual
        byMatrixVariant.forEach((val, mKey) => {
          if (val.productId === p.id && !variantEntries.has(mKey)) {
            const parts = mKey.split('::');
            variantEntries.set(mKey, {
              sizeLabel: parts[1] || '',
              variationLabel: parts[2] || '',
              variantLabel: val.variantLabel
            });
          }
        });

        if (variantEntries.size === 0) {
          variantEntries.set(`${p.id}::::`, { sizeLabel: '', variationLabel: '', variantLabel: '' });
        }

        variantEntries.forEach((vInfo, mKey) => {
          const sold = byMatrixVariant.get(mKey);
          const qty = sold ? sold.quantity : 0;
          const netRevenue = sold ? sold.netRevenue : 0;
          const avgMonthly = Math.round(qty / monthCount);
          const stock = getVariantStock(p, vInfo.sizeLabel, vInfo.variationLabel);

          let suggestion = 'Acompanhar giro';
          let tone: 'rose' | 'amber' | 'slate' = 'slate';
          if (qty === 0 && stock > 0) {
            suggestion = 'Campanha BOGO / Queima de Estoque';
            tone = 'rose';
          } else if (qty === 0 && stock === 0) {
            suggestion = 'Sem saída e sem estoque';
            tone = 'slate';
          } else if (avgMonthly < 3 && stock > 0) {
            suggestion = 'Combo ou Cupom Promocional';
            tone = 'amber';
          }

          catalogCandidates.push({
            id: mKey,
            name: formattedName,
            variantLabel: vInfo.variantLabel,
            categoryName: catName,
            stock,
            quantity: qty,
            netRevenue,
            avgMonthly,
            suggestion,
            tone
          });
        });
      });

    catalogCandidates.sort((a, b) => {
      if (a.quantity !== b.quantity) return a.quantity - b.quantity;
      return b.stock - a.stock;
    });

    return {
      categoryRanking: sortedCategories,
      topProductsByValue: [...allSoldProducts].sort((a, b) => b.netRevenue - a.netRevenue).slice(0, 10),
      topProductsByQuantity: [...allSoldProducts].sort((a, b) => b.quantity - a.quantity).slice(0, 10),
      totals: {
        totalNet,
        totalQty,
        uniqueProducts: allSoldProducts.length,
        activeCategories: sortedCategories.length
      },
      monthsList: sortedMonths,
      monthlyMatrixRows: matrixRows,
      lowSellingProducts: catalogCandidates
    };
  }, [filteredOrders, products, categories, categoryFilter, coverageFactor]);

  const handleToggleMatrixSort = (key: 'name' | 'quantity' | 'avgMonthly' | 'minStock') => {
    if (matrixSortKey === key) {
      setMatrixSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setMatrixSortKey(key);
      setMatrixSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const filteredMatrixRows = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    const list = monthlyMatrixRows.filter(r => {
      if (matrixStatusFilter === 'RESTOCK' && !r.needsRestock) return false;
      if (matrixStatusFilter === 'OK' && r.needsRestock) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.categoryName.toLowerCase().includes(q) ||
        r.variantLabel.toLowerCase().includes(q)
      );
    });

    const dir = matrixSortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (matrixSortKey === 'name') {
        const nameCmp = a.name.localeCompare(b.name) * dir;
        if (nameCmp !== 0) return nameCmp;
        return a.variantLabel.localeCompare(b.variantLabel) * dir;
      }
      const diff = (a[matrixSortKey] - b[matrixSortKey]) * dir;
      return diff !== 0 ? diff : a.name.localeCompare(b.name);
    });
  }, [monthlyMatrixRows, productSearch, matrixStatusFilter, matrixSortKey, matrixSortDir]);

  const visibleLowSelling = useMemo(() => {
    const list = onlyWithStockLowSales
      ? lowSellingProducts.filter(p => p.stock > 0)
      : lowSellingProducts;
    return list.slice(0, 15);
  }, [lowSellingProducts, onlyWithStockLowSales]);

  return (
    <div className="space-y-1.5">
      {/* KPIs do Relatório de Produtos */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-1.5">
        <div className="bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Valor Líquido s/ Frete</span>
            <div className="w-5 h-5 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <DollarSign size={11} />
            </div>
          </div>
          <p className="text-base font-black text-slate-900 tabular-nums leading-tight mt-0.5">
            R$ {formatCurrency(totals.totalNet)}
          </p>
          <p className="text-[9px] font-semibold text-slate-500">Receita líquida dos itens</p>
        </div>

        <div className="bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Unidades Vendidas</span>
            <div className="w-5 h-5 rounded-md bg-sky-50 text-sky-700 flex items-center justify-center">
              <ShoppingBag size={11} />
            </div>
          </div>
          <p className="text-base font-black text-slate-900 tabular-nums leading-tight mt-0.5">
            {totals.totalQty.toLocaleString('pt-BR')}
          </p>
          <p className="text-[9px] font-semibold text-slate-500">Soma de itens nos pedidos pagos</p>
        </div>

        <div className="bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Produtos Vendidos</span>
            <div className="w-5 h-5 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center">
              <Package size={11} />
            </div>
          </div>
          <p className="text-base font-black text-slate-900 tabular-nums leading-tight mt-0.5">
            {totals.uniqueProducts}
          </p>
          <p className="text-[9px] font-semibold text-slate-500">SKUs distintos com saída</p>
        </div>

        <div className="bg-white px-3 py-2 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-black uppercase tracking-widest text-slate-400">Categorias</span>
            <div className="w-5 h-5 rounded-md bg-slate-100 text-[#002b5c] flex items-center justify-center">
              <Layers size={11} />
            </div>
          </div>
          <p className="text-base font-black text-slate-900 tabular-nums leading-tight mt-0.5">
            {totals.activeCategories}
          </p>
          <p className="text-[9px] font-semibold text-slate-500">Categorias com vendas</p>
        </div>
      </div>

      {/* Ranking de Vendas por Categoria de Produto (Valor s/ frete) */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
            <Award size={14} />
          </div>
          <div>
            <h3 className="text-xs font-black text-slate-900 leading-tight">
              Ranking de Vendas por Categoria de Produto
            </h3>
            <p className="text-[10px] font-medium text-slate-500">
              Valor Líquido s/ frete e participação por categoria
            </p>
          </div>
        </div>

        {categoryRanking.length === 0 ? (
          <div className="py-6 text-center text-xs font-semibold text-slate-400">
            Nenhuma venda encontrada para os filtros aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[9px] font-black uppercase tracking-widest text-slate-400">
                  <th className="py-1.5 px-2 w-10">#</th>
                  <th className="py-1.5 px-2">Categoria</th>
                  <th className="py-1.5 px-2 text-center">Qtd.</th>
                  <th className="py-1.5 px-2 w-40 hidden sm:table-cell">Participação</th>
                  <th className="py-1.5 px-2 text-right">Valor Líquido s/ frete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {categoryRanking.map((cat, idx) => {
                  const share = totals.totalNet > 0 ? (cat.netRevenue / totals.totalNet) * 100 : 0;
                  return (
                    <tr key={cat.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-1.5 px-2">
                        <span
                          className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-black ${idx === 0
                              ? 'bg-amber-400 text-white'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-800'
                                : idx === 2
                                  ? 'bg-amber-700/70 text-white'
                                  : 'bg-slate-100 text-slate-600'
                            }`}
                        >
                          {idx + 1}
                        </span>
                      </td>
                      <td className="py-1.5 px-2 font-bold text-slate-900">{cat.name}</td>
                      <td className="py-1.5 px-2 text-center font-bold text-slate-600 tabular-nums">
                        {cat.quantity}
                      </td>
                      <td className="py-1.5 px-2 hidden sm:table-cell">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#002b5c] rounded-full"
                              style={{ width: `${Math.min(100, share)}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-bold text-slate-500 tabular-nums w-10 text-right">
                            {share.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-right font-black text-emerald-600 tabular-nums">
                        R$ {formatCurrency(cat.netRevenue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Gráficos: Mais Vendidos por Valor e por Quantidade */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5">
        {/* TOP 10 Produtos por Valor */}
        <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-[#002b5c]/10 text-[#002b5c] flex items-center justify-center">
              <DollarSign size={14} />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 leading-tight">
                Produtos Mais Vendidos por Valor
              </h3>
              <p className="text-[10px] font-medium text-slate-500">Top 10 em Valor Líquido s/ frete</p>
            </div>
          </div>

          {topProductsByValue.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-xs font-semibold text-slate-400">
              Nenhum produto vendido no recorte atual.
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProductsByValue} layout="vertical" margin={{ top: 6, right: 92, left: 6, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={formatCompactCurrency}
                    tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={150}
                    interval={0}
                    tickFormatter={(name: string) => (name && name.length > 21 ? `${name.slice(0, 19)}…` : name)}
                    tick={{ fontSize: 10, fill: '#0f172a', fontWeight: 700 }}
                  />
                  <Tooltip
                    formatter={(value: any) => [`R$ ${formatCurrency(Number(value))}`, 'Líquido s/ frete']}
                    labelFormatter={(label: any) => `${label}`}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)',
                      fontSize: '11px',
                      fontWeight: 700
                    }}
                  />
                  <Bar dataKey="netRevenue" fill="#002b5c" radius={[0, 6, 6, 0]} barSize={20}>
                    <LabelList
                      dataKey="netRevenue"
                      position="right"
                      formatter={(v: any) => `R$ ${formatCurrency(Number(v))}`}
                      style={{ fontSize: 10, fontWeight: 800, fill: '#002b5c' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* TOP 10 Produtos por Quantidade */}
        <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm">
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Package size={14} />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 leading-tight">
                Produtos Mais Vendidos por Quantidade
              </h3>
              <p className="text-[10px] font-medium text-slate-500">Top 10 em unidades vendidas</p>
            </div>
          </div>

          {topProductsByQuantity.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-xs font-semibold text-slate-400">
              Nenhum produto vendido no recorte atual.
            </div>
          ) : (
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProductsByQuantity} layout="vertical" margin={{ top: 6, right: 64, left: 6, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={150}
                    interval={0}
                    tickFormatter={(name: string) => (name && name.length > 21 ? `${name.slice(0, 19)}…` : name)}
                    tick={{ fontSize: 10, fill: '#0f172a', fontWeight: 700 }}
                  />
                  <Tooltip
                    formatter={(value: any) => [`${Number(value)} un.`, 'Quantidade']}
                    labelFormatter={(label: any) => `${label}`}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)',
                      fontSize: '11px',
                      fontWeight: 700
                    }}
                  />
                  <Bar dataKey="quantity" fill="#059669" radius={[0, 6, 6, 0]} barSize={20}>
                    <LabelList
                      dataKey="quantity"
                      position="right"
                      formatter={(v: any) => `${Number(v)} un.`}
                      style={{ fontSize: 10, fontWeight: 800, fill: '#059669' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Comparativo Mês a Mês + Média Mensal + Estoque Mínimo Recomendado */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
              <Calendar size={14} />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 leading-tight">
                Comparativo Mês a Mês, Média de Venda e Estoque Mínimo
              </h3>
              <p className="text-[10px] font-medium text-slate-500">
                Quantidade vendida por mês, média mensal ({monthsList.length || 1} {monthsList.length === 1 ? 'mês' : 'meses'}) e sugestão de estoque mínimo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="relative">
              <Search size={11} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={productSearch}
                onChange={e => setProductSearch(e.target.value)}
                placeholder="Buscar produto..."
                className="bg-slate-50 border border-slate-200 pl-6 pr-2 py-1 rounded-lg text-[11px] font-semibold text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] w-40"
              />
            </div>

            <select
              value={matrixStatusFilter}
              onChange={e => setMatrixStatusFilter(e.target.value as 'ALL' | 'RESTOCK' | 'OK')}
              aria-label="Filtrar por status de estoque"
              className="bg-slate-50 border border-slate-200 px-2 py-1 rounded-lg text-[11px] font-bold text-slate-700 outline-none focus:bg-white focus:border-[#002b5c] cursor-pointer"
            >
              <option value="ALL">Status: Todos</option>
              <option value="RESTOCK">Repor</option>
              <option value="OK">OK</option>
            </select>

            <div className="flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg text-[10px] font-black">
              <span className="px-1.5 text-slate-500 uppercase tracking-wider text-[9px]">Cobertura:</span>
              {([
                { val: 1.5 as const, label: '45d (+50%)' },
                { val: 2 as const, label: '60d (+100%)' }
              ]).map(opt => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setCoverageFactor(opt.val)}
                  className={`px-2 py-0.5 rounded-md transition-all ${coverageFactor === opt.val
                      ? 'bg-[#002b5c] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredMatrixRows.length === 0 ? (
          <div className="py-6 text-center text-xs font-semibold text-slate-400">
            Nenhum produto encontrado para o comparativo mensal.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[380px] overflow-y-auto border border-slate-100 rounded-lg">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-slate-50 z-10 shadow-[0_1px_0_0_#e2e8f0]">
                <tr className="text-[9px] font-black uppercase tracking-widest text-slate-500">
                  <th
                    onClick={() => handleToggleMatrixSort('name')}
                    className="py-2 px-2 cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                  >
                    Produto {matrixSortKey === 'name' ? (matrixSortDir === 'asc' ? '↑' : '↓') : '↕'}
                  </th>
                  {monthsList.map(m => (
                    <th key={m.key} className="py-2 px-2 text-center whitespace-nowrap">{m.label}</th>
                  ))}
                  <th
                    onClick={() => handleToggleMatrixSort('quantity')}
                    className="py-2 px-2 text-center cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                  >
                    Total {matrixSortKey === 'quantity' ? (matrixSortDir === 'asc' ? '↑' : '↓') : '↕'}
                  </th>
                  <th
                    onClick={() => handleToggleMatrixSort('avgMonthly')}
                    className="py-2 px-2 text-center cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                  >
                    Média/Mês {matrixSortKey === 'avgMonthly' ? (matrixSortDir === 'asc' ? '↑' : '↓') : '↕'}
                  </th>
                  <th
                    onClick={() => handleToggleMatrixSort('minStock')}
                    className="py-2 px-2 text-center cursor-pointer select-none hover:text-[#002b5c] transition-colors"
                  >
                    Est. Mínimo {matrixSortKey === 'minStock' ? (matrixSortDir === 'asc' ? '↑' : '↓') : '↕'}
                  </th>
                  <th className="py-2 px-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px]">
                {filteredMatrixRows.map(row => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-1.5 px-2 min-w-[200px]">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-bold text-slate-900 leading-tight">{row.name}</p>
                        {row.variantLabel && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[9px] font-black leading-none">
                            {row.variantLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-[9px] font-semibold text-slate-400">{row.categoryName}</p>
                    </td>
                    {monthsList.map(m => (
                      <td key={m.key} className="py-1.5 px-2 text-center font-semibold text-slate-600 tabular-nums">
                        {row.byMonth[m.key] || 0}
                      </td>
                    ))}
                    <td className="py-1.5 px-2 text-center font-black text-slate-800 tabular-nums">
                      {row.quantity}
                    </td>
                    <td className="py-1.5 px-2 text-center font-bold text-[#002b5c] tabular-nums">
                      {row.avgMonthly}
                    </td>
                    <td className="py-1.5 px-2 text-center font-black text-amber-700 tabular-nums">
                      {row.minStock}
                    </td>
                    <td className="py-1.5 px-2 text-right whitespace-nowrap">
                      {row.needsRestock ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-black uppercase">
                          <AlertTriangle size={9} /> Repor
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9px] font-black uppercase">
                          OK
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Produtos Menos Vendidos — Candidatos a Campanha de Vendas */}
      <div className="bg-white p-3 rounded-xl border border-slate-200/80 shadow-sm space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <Megaphone size={14} />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900 leading-tight">
                Produtos Menos Vendidos — Sugestão de Campanha
              </h3>
              <p className="text-[10px] font-medium text-slate-500">
                Produtos com menor saída no período (inclui itens com 0 vendas) para ações promocionais
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setOnlyWithStockLowSales(prev => !prev)}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border transition-colors self-start sm:self-auto ${onlyWithStockLowSales
                ? 'bg-[#002b5c] text-white border-[#002b5c]'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
          >
            {onlyWithStockLowSales ? 'Mostrando: Com Estoque > 0' : 'Filtrar: Com Estoque > 0'}
          </button>
        </div>

        {visibleLowSelling.length === 0 ? (
          <div className="py-6 text-center text-xs font-semibold text-slate-400">
            Nenhum produto encontrado neste filtro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[9px] font-black uppercase tracking-widest text-slate-400">
                  <th className="py-1.5 px-2">Produto</th>
                  <th className="py-1.5 px-2">Categoria</th>
                  <th className="py-1.5 px-2 text-center">Qtd. Vendida</th>
                  <th className="py-1.5 px-2 text-center">Média/Mês</th>
                  <th className="py-1.5 px-2 text-right">Ação Sugerida</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px]">
                {visibleLowSelling.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-1.5 px-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900">{item.name}</span>
                        {item.variantLabel && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[9px] font-black leading-none">
                            {item.variantLabel}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-1.5 px-2 font-medium text-slate-500">{item.categoryName}</td>
                    <td className="py-1.5 px-2 text-center font-black text-slate-800 tabular-nums">{item.quantity}</td>
                    <td className="py-1.5 px-2 text-center font-semibold text-slate-600 tabular-nums">
                      {item.avgMonthly}
                    </td>
                    <td className="py-1.5 px-2 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9px] font-black uppercase border ${item.tone === 'rose'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : item.tone === 'amber'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                      >
                        {item.suggestion}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
