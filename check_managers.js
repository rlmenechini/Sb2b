import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

async function main() {
  const envFile = fs.readFileSync('.env.production', 'utf8');
  const envConfig = envFile.split('\n').reduce((acc, line) => {
    const parts = line.split('=');
    if (parts.length >= 2) {
      const key = parts[0].trim();
      const value = parts.slice(1).join('=').trim();
      acc[key] = value;
    }
    return acc;
  }, {});

  const supabaseUrl = envConfig['VITE_SUPABASE_URL'];
  const supabaseKey = envConfig['VITE_SUPABASE_ANON_KEY'];
  const supabase = createClient(supabaseUrl, supabaseKey);

  const { data: users } = await supabase.from('users').select('*');
  const { data: orders } = await supabase.from('orders').select('*');

  console.log('=== BUSCANDO CLAYTON VIEIRA ===');
  const claytons = users.filter(u => u.name.toLowerCase().includes('clayton') || u.name.toLowerCase().includes('vieira'));
  console.log('Claytons encontrados:', claytons.map(u => ({ id: u.id, name: u.name, role: u.role, manager_id: u.manager_id })));

  for (const user of claytons) {
    const team = users.filter(u => u.manager_id === user.id);
    const teamMemberIds = new Set(team.map(m => m.id));
    
    const validSaleStatuses = ['APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'IN_TRANSIT', 'DELIVERED', 'SHIPPED'];
    const mySales = orders.filter(o => {
      const isStatusValid = validSaleStatuses.includes(o.status);
      const isMyReferral = o.affiliate_id === user.id || (o.affiliate_id && teamMemberIds.has(o.affiliate_id));
      return isStatusValid && isMyReferral;
    });

    console.log(`\n👤 Parceiro: ${user.name} (${user.role}) - ID: ${user.id}`);
    console.log(`   Tamanho do Time: ${team.length}`);
    console.log(`   Vendas Associadas válidas: ${mySales.length}`);

    const last6Months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date();
      d.setMonth(d.getMonth() - (5 - i));
      return {
        month: d.toLocaleString('pt-BR', { month: 'short' }).toUpperCase(),
        monthNum: d.getMonth(),
        year: d.getFullYear(),
        total: 0
      };
    });

    mySales.forEach(o => {
      const orderDate = new Date(o.created_at);
      const m = orderDate.getMonth();
      const y = orderDate.getFullYear();
      const dataPoint = last6Months.find(p => p.monthNum === m && p.year === y);
      if (dataPoint) {
        dataPoint.total += (parseFloat(o.total) - (parseFloat(o.shipping_cost) || 0));
      }
    });

    console.log('   Gráfico de Vendas:');
    console.log(JSON.stringify(last6Months, null, 2));
  }
}

main().catch(console.error);
