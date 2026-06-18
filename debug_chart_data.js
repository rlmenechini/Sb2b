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

  console.log('--- BUSCANDO TODOS OS USUÁRIOS ---');
  const { data: users, error: usersErr } = await supabase
    .from('users')
    .select('id, name, role, manager_id, affiliate_code');
  
  if (usersErr) {
    console.error('Erro ao buscar usuários:', usersErr);
    return;
  }
  console.log(`Total de usuários: ${users.length}`);

  console.log('\n--- BUSCANDO TODOS OS PEDIDOS ---');
  const { data: orders, error: ordersErr } = await supabase
    .from('orders')
    .select('id, status, affiliate_id, manager_id, total, shipping_cost, created_at');

  if (ordersErr) {
    console.error('Erro ao buscar pedidos:', ordersErr);
    return;
  }
  console.log(`Total de pedidos: ${orders.length}`);

  console.log('\n--- ANALISANDO DADOS DE CADA GESTOR/AFILIADO ---');
  for (const user of users) {
    if (user.role !== 'AFFILIATE' && user.role !== 'MANAGER') continue;

    // Calcular o time dele
    const team = users.filter(u => u.manager_id === user.id);
    const teamMemberIds = new Set(team.map(m => m.id));

    // Filtrar os pedidos diretos e indiretos dele
    const validSaleStatuses = ['APPROVED', 'LABEL_GENERATED', 'PRINT_LABEL', 'IN_TRANSIT', 'DELIVERED', 'SHIPPED'];
    const mySales = orders.filter(o => {
      const isStatusValid = validSaleStatuses.includes(o.status);
      const isMyReferral = o.affiliate_id === user.id || (o.affiliate_id && teamMemberIds.has(o.affiliate_id));
      return isStatusValid && isMyReferral;
    });

    if (mySales.length > 0) {
      console.log(`\n👤 Parceiro: ${user.name} (${user.role}) - ID: ${user.id}`);
      console.log(`   Tamanho do Time: ${team.length}`);
      console.log(`   Vendas Associadas válidas: ${mySales.length}`);
      
      // Calcular o gráfico dos últimos 6 meses para ele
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

      console.log('   Gráfico de Vendas (Últimos 6 Meses):');
      console.log(JSON.stringify(last6Months.map(p => ({ month: p.month, val: p.total })), null, 2));
    }
  }
}

main().catch(console.error);
