
import { Product, User, UserRole, Order, Category, CommissionTier, Testimonial } from './types';

export const CATEGORIES: Category[] = [
  {
    id: 'cat_limpador',
    name: 'Limpador de Uso Geral',
    iconName: 'Droplets',
    description: 'Soluções eficientes para limpeza de superfícies',
    subCategories: [
      { id: 'sub_onbio', name: 'Onbio' }
    ]
  },
  {
    id: 'cat_difusor',
    name: 'Difusor de Ambiente',
    iconName: 'Wind',
    description: 'Fragrâncias exclusivas para seu bem-estar',
    subCategories: [
      { id: 'sub_gold', name: 'Gold' },
      { id: 'sub_prestige', name: 'Prestigie' }
    ]
  }
];

export const PRODUCTS: Product[] = [
  {
    id: 'l1',
    name: 'Limpador Onbio Tradicional',
    description: 'Novo limpador concentrado de uso geral Onbio. Limpeza eficiente com fragrância tradicional duradoura.',
    price: 42.00,
    images: ['https://images.unsplash.com/photo-1584622781564-1d987f7333c1?auto=format&fit=crop&q=80&w=600'],
    categoryId: 'cat_limpador',
    subCategoryId: 'sub_onbio',
    stock: 200,
    sizes: ['2 Litros', '5 Litros', '500 ml'],
    sizePrices: [42.00, 82.00, 19.90],
    weight: 2.2, width: 15, height: 30, length: 15
  },
  {
    id: 'l2',
    name: 'Onbio Ultra Gel Desengordurante',
    description: 'Poderoso contra gorduras difíceis em cozinhas e áreas gourmet.',
    price: 34.50,
    images: ['https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&q=80&w=600'],
    categoryId: 'cat_limpador',
    subCategoryId: 'sub_onbio',
    stock: 120,
    sizes: ['500 ml', '1 Litro'],
    sizePrices: [34.50, 59.90],
    weight: 1.1, width: 10, height: 25, length: 10
  },
  {
    id: 'g1',
    name: 'Haroma Spray Gold Bamboo',
    description: 'Refrescante e atemporal. A fragrância favorita da linha Gold.',
    price: 65.98,
    images: ['https://images.unsplash.com/photo-1584622781564-1d987f7333c1?auto=format&fit=crop&q=80&w=600'],
    categoryId: 'cat_difusor',
    subCategoryId: 'sub_gold',
    stock: 150,
    weight: 0.6, width: 8, height: 20, length: 8
  },
  {
    id: 'p1',
    name: 'Haroma Prestigie Platinum',
    description: 'O ápice da sofisticação. Fragrância amadeirada nobre com notas de sândalo.',
    price: 89.90,
    images: ['https://images.unsplash.com/photo-1595928642581-f50f4f3453a5?auto=format&fit=crop&q=80&w=600'],
    categoryId: 'cat_difusor',
    subCategoryId: 'sub_prestige',
    stock: 50,
    weight: 0.8, width: 10, height: 18, length: 10
  }
];

export const INITIAL_TIERS: CommissionTier[] = [
  { id: 'tier_bronze', name: 'Bronze', minSales: 0, managerBonusPercentage: 0.00 },
  { id: 'tier_prata', name: 'Prata', minSales: 5000, managerBonusPercentage: 0.01 },
  { id: 'tier_ouro', name: 'Ouro', minSales: 15000, managerBonusPercentage: 0.03 },
];

export const MOCK_USERS: User[] = [
  {
    id: 'u_admin',
    name: 'Super Administrador',
    email: 'admin@nexus.com',
    password: 'admin123',
    role: UserRole.ADMIN,
    joinedAt: '2023-01-01',
    address: {
      street: 'Rua Visconde de Taunay 103 Antigo',
      number: '63',
      neighborhood: 'Jardim Munhoz',
      zipCode: '07033191',
      city: 'Guarulhos',
      state: 'SP'
    }
  },
  { id: 'u_mgr1', name: 'Alice Gestora', email: 'alice@nexus.com', password: 'Onbio123', mustResetPassword: true, role: UserRole.MANAGER, joinedAt: '2023-02-15' },
  { id: 'u_aff1', name: 'Bob Afiliado', email: 'bob@nexus.com', password: 'Onbio123', mustResetPassword: true, role: UserRole.AFFILIATE, managerId: 'u_mgr1', affiliateCode: 'BOB2024', joinedAt: '2023-03-10', bankAccount: { bankName: 'Nubank', agency: '0001', account: '12345-6', pixKey: 'bob@email.com' } },
  {
    id: 'u_ricardo',
    name: 'Ricardo',
    email: 'rmenechini@hotmail.com',
    role: UserRole.CUSTOMER,
    joinedAt: new Date().toISOString(),
    cpf: '22861500875',
    address: { street: 'Insbruck', number: '19', neighborhood: 'Agua Azul', zipCode: '07159110', city: 'Guarulhos', state: 'SP' }
  }
];

export const MOCK_ORDERS: Order[] = [];

export const COMMISSION_RULES = {
  TYPE: 'PERCENT' as 'PERCENT' | 'FIXED',
  AFFILIATE_FIXED_PERCENTAGE: 0.10,
  MANAGER_BASE_PERCENTAGE: 0.02,
  RELEASE_DAYS: 7
};

export const MOCK_TESTIMONIALS: Testimonial[] = [
  { id: 't1', name: 'Juliana Mendes', role: 'Cliente Satisfeita', content: 'Os limpadores Onbio mudaram minha rotina.', rating: 5 }
];
