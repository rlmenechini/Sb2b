import fs from 'fs';

function main() {
  if (!fs.existsSync('pretty_logs.json')) {
    console.log('pretty_logs.json não existe.');
    return;
  }

  const logs = JSON.parse(fs.readFileSync('pretty_logs.json', 'utf8'));
  console.log(`Total de logs carregados: ${logs.length}`);

  const mpWebhookLogs = logs.filter(l => 
    l.event_message && l.event_message.includes('mercadopago-webhook')
  );

  console.log(`\n=== ÚLTIMOS LOGS DO WEBHOOK MERCADO PAGO (${mpWebhookLogs.length}) ===`);
  mpWebhookLogs.slice(-20).forEach((l, idx) => {
    console.log(`[${idx + 1}] Timestamp: ${l.timestamp || 'N/A'}`);
    console.log(`    Message: ${l.event_message}`);
    console.log(`    Metadata: ${JSON.stringify(l.metadata || {})}`);
    console.log('');
  });
}

main();
