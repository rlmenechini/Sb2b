const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\types.ts");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

const old_campaign = `export interface Campaign {
  id: string;
  name: string;
  objective: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: CampaignStatus;
  productIds: string[];
  couponId?: string;
  prizeDescription?: string;
  prizes?: CampaignPrize[];
  salesGoal?: number;
  revenueGoal?: number;
  salesAchieved: number;
  revenueAchieved: number;
  createdAt: string;
  updatedAt: string;
}`;

const new_campaign = `export interface Campaign {
  id: string;
  name: string;
  objective: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  status: CampaignStatus;
  productIds: string[];
  couponId?: string;
  prizeDescription?: string;
  prizes?: CampaignPrize[];
  salesGoal?: number;
  revenueGoal?: number;
  salesAchieved: number;
  revenueAchieved: number;
  createdAt: string;
  updatedAt: string;
  discountPercentage?: number;
  targetType?: 'CATEGORY' | 'SUBCATEGORY' | 'PRODUCT' | 'ALL';
  targetIds?: string[];
}`;

if (content.includes(old_campaign)) {
  content = content.replace(old_campaign, new_campaign);
  console.log("Successfully updated Campaign type definition in types.ts.");
} else {
  console.log("Could not find the Campaign interface in types.ts.");
}

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
