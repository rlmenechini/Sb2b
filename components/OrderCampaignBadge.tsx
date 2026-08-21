import React, { useState, useEffect, useMemo } from 'react';
import { Order, OrderStatus, Product, Campaign } from '../types';
import { getCampaigns } from '../src/services/analytics';
import { Megaphone } from 'lucide-react';

interface OrderCampaignBadgeProps {
  order: Order;
  products: Product[];
}

export const OrderCampaignBadge: React.FC<OrderCampaignBadgeProps> = ({ order, products }) => {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);

  useEffect(() => {
    getCampaigns().then(camps => {
      setCampaigns(camps.filter(c => c.status === 'ACTIVE' || c.status === 'ENDED'));
    }).catch(console.error);
  }, []);

  const matchedCampaigns = useMemo(() => {
    if (!campaigns.length || !order.campaignId) return [];

    const camp = campaigns.find(c => c.id === order.campaignId);
    return camp ? [camp] : [];
  }, [campaigns, order.campaignId]);

  if (matchedCampaigns.length === 0) return null;

  return (
    <div className="mt-2 flex items-center flex-wrap gap-2">
      {matchedCampaigns.map(c => (
        <div key={c.id} className="flex items-center gap-1.5 px-2 py-1 bg-fuchsia-50 text-fuchsia-700 text-[10px] font-black uppercase tracking-widest rounded shadow-sm border border-fuchsia-100">
          <Megaphone size={12} />
          <span>Campanha: {c.name}</span>
        </div>
      ))}
    </div>
  );
};
