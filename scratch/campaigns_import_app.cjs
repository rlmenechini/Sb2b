const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\App.tsx");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_import = `import { User, UserRole, Product, CartItem, Order, OrderStatus, Commission, Category, CommissionTier, SiteCustomization, Coupon, Testimonial, AffiliateRequest, WithdrawalRequest, LogisticsConfig, PaymentConfig, BlingConfig, BlingOrderQueue } from './types';`;
const new_import = `import { User, UserRole, Product, CartItem, Order, OrderStatus, Commission, Category, CommissionTier, SiteCustomization, Coupon, Testimonial, AffiliateRequest, WithdrawalRequest, LogisticsConfig, PaymentConfig, BlingConfig, BlingOrderQueue, Campaign } from './types';`;

if (content.includes(old_import)) {
  content = content.replace(old_import, new_import);
  console.log("Successfully imported Campaign type in App.tsx.");
} else {
  console.log("Could not find the types import list in App.tsx.");
}

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
