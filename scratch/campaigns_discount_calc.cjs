const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\App.tsx");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Add import getCampaigns
const old_import = `import { CartDrawer } from './components/CartDrawer';`;
const new_import = `import { CartDrawer } from './components/CartDrawer';\nimport { getCampaigns } from './src/services/analytics';`;

if (!content.includes("import { getCampaigns }")) {
  content = content.replace(old_import, new_import);
}

// 2. Add campaigns state in App component
const old_state = `  const [products, setProducts] = useState<Product[]>([]);`;
const new_state = `  const [products, setProducts] = useState<Product[]>([]);\n  const [campaigns, setCampaigns] = useState<Campaign[]>([]);`;

if (!content.includes("const [campaigns, setCampaigns]")) {
  content = content.replace(old_state, new_state);
}

// 3. Add fetch campaigns in useEffect startup block
const old_fase1 = `      // FASE 1.5: Configurações essenciais (Logística/Pagamento) - Carrega para todos (público)`;
const new_fase1 = `      // Carregar Campanhas para desconto
      getCampaigns().then((data) => {
        if (isMountedRef.current) {
          setCampaigns(data);
        }
      }).catch(err => console.error("Error loading campaigns in App:", err));

      // FASE 1.5: Configurações essenciais (Logística/Pagamento) - Carrega para todos (público)`;

if (!content.includes("getCampaigns().then((data)")) {
  content = content.replace(old_fase1, new_fase1);
}

// 4. Update productsWithDiscounts useMemo hook logic
const old_memo = `  const productsWithDiscounts = React.useMemo(() => {
    const NON_CUSTOMER_ROLES = ['AFFILIATE', 'MANAGER', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA', 'ADMIN'];
    const affiliate = activeAffiliate || (NON_CUSTOMER_ROLES.includes(currentUser?.role || '') ? currentUser : null);

    if (!affiliate) return products;

    return products.map(product => {
      const category = categories.find(c => String(c.id) === String(product.categoryId));

      // 1️⃣ Prioridade: desconto da Categoria (aplica a todos os produtos da categoria)
      const categoryDiscount = category?.affiliateDiscountPercentage || 0;

      // 2️⃣ Fallback: desconto da Subcategoria (só se categoria = 0)
      const subCategory = category?.subCategories?.find(sc => String(sc.id) === String(product.subCategoryId));
      const subCategoryDiscount = subCategory?.affiliateDiscountPercentage || 0;

      const discountPct = categoryDiscount > 0 ? categoryDiscount : subCategoryDiscount;`;

const new_memo = `  const productsWithDiscounts = React.useMemo(() => {
    const NON_CUSTOMER_ROLES = ['AFFILIATE', 'MANAGER', 'SUPERVISORA', 'EMBAIXADORA', 'DIRETORA_EXECUTIVA', 'ADMIN'];
    const affiliate = activeAffiliate || (NON_CUSTOMER_ROLES.includes(currentUser?.role || '') ? currentUser : null);

    if (!affiliate) return products;

    // Buscar campanhas ativas para aplicar desconto
    const todayStr = new Date().toISOString().split('T')[0];
    const activeCampaigns = campaigns.filter(c => 
      c.status === 'ACTIVE' && 
      c.startDate <= todayStr && 
      c.endDate >= todayStr &&
      c.discountPercentage !== undefined && 
      c.discountPercentage > 0
    );

    return products.map(product => {
      // Regra de Campanha: desconto da Campanha assume no lugar da categoria/subcategoria
      const matchingCampaign = activeCampaigns.find(c => {
        if (c.targetType === 'PRODUCT' && c.targetIds?.includes(product.id)) return true;
        if (c.targetType === 'CATEGORY' && c.targetIds?.includes(product.categoryId)) return true;
        if (c.targetType === 'SUBCATEGORY' && product.subCategoryId && c.targetIds?.includes(product.subCategoryId)) return true;
        if (c.targetType === 'ALL') return true;
        return false;
      });

      let discountPct = 0;

      if (matchingCampaign && matchingCampaign.discountPercentage !== undefined) {
        discountPct = matchingCampaign.discountPercentage;
      } else {
        const category = categories.find(c => String(c.id) === String(product.categoryId));
        const categoryDiscount = category?.affiliateDiscountPercentage || 0;
        const subCategory = category?.subCategories?.find(sc => String(sc.id) === String(product.subCategoryId));
        const subCategoryDiscount = subCategory?.affiliateDiscountPercentage || 0;
        discountPct = categoryDiscount > 0 ? categoryDiscount : subCategoryDiscount;
      }`;

content = content.replace(old_memo, new_memo);

// Also add campaigns to the useMemo dependency array
content = content.replace(
  `}, [products, categories, activeAffiliate, currentUser]);`,
  `}, [products, categories, activeAffiliate, currentUser, campaigns]);`
);

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully updated App.tsx with campaign discounts logic.");
