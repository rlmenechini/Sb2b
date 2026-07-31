const fs = require('fs');
const path = require('path');

const filePath = path.normalize("c:\\Users\\rlmenechini\\Documents\\Backup_Ricardo\\Onbio\\Onbio_ Novo_Site\\src\\services\\analytics.ts");
let content = fs.readFileSync(filePath, 'utf-8');

const hasCrlf = content.includes('\r\n');
if (hasCrlf) {
  content = content.replace(/\r\n/g, '\n');
}

// 1. Update getCampaigns mapping
const old_get = `    salesGoal: c.sales_goal,
    revenueGoal: c.revenue_goal,
    salesAchieved: c.sales_achieved,
    revenueAchieved: c.revenue_achieved,
    createdAt: c.created_at,
    updatedAt: c.updated_at
  }));`;

const new_get = `    salesGoal: c.sales_goal,
    revenueGoal: c.revenue_goal,
    salesAchieved: c.sales_achieved,
    revenueAchieved: c.revenue_achieved,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
    discountPercentage: c.discount_percentage !== null ? parseFloat(c.discount_percentage) : undefined,
    targetType: c.target_type || undefined,
    targetIds: c.target_ids || []
  }));`;

content = content.replace(old_get, new_get);

// 2. Update createCampaign insert parameters
const old_create = `    sales_goal: campaign.salesGoal || null,
    revenue_goal: campaign.revenueGoal || null,
  });`;

const new_create = `    sales_goal: campaign.salesGoal || null,
    revenue_goal: campaign.revenueGoal || null,
    discount_percentage: campaign.discountPercentage !== undefined ? campaign.discountPercentage : null,
    target_type: campaign.targetType || null,
    target_ids: campaign.targetIds || []
  });`;

content = content.replace(old_create, new_create);

// 3. Update updateCampaign parameters
const old_update = `  if (campaign.salesGoal !== undefined) updateData.sales_goal = campaign.salesGoal;
  if (campaign.revenueGoal !== undefined) updateData.revenue_goal = campaign.revenueGoal;
  
  if (campaign.salesAchieved !== undefined) updateData.sales_achieved = campaign.salesAchieved;`;

const new_update = `  if (campaign.salesGoal !== undefined) updateData.sales_goal = campaign.salesGoal;
  if (campaign.revenueGoal !== undefined) updateData.revenue_goal = campaign.revenueGoal;
  
  if (campaign.salesAchieved !== undefined) updateData.sales_achieved = campaign.salesAchieved;
  if (campaign.revenueAchieved !== undefined) updateData.revenue_achieved = campaign.revenueAchieved;
  if (campaign.discountPercentage !== undefined) updateData.discount_percentage = campaign.discountPercentage;
  if (campaign.targetType !== undefined) updateData.target_type = campaign.targetType;
  if (campaign.targetIds !== undefined) updateData.target_ids = campaign.targetIds;`;

content = content.replace(old_update, new_update);

if (hasCrlf) {
  content = content.replace(/\n/g, '\r\n');
}

fs.writeFileSync(filePath, content, 'utf-8');
console.log("Successfully updated Campaigns service functions in analytics.ts.");
