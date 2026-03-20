// Script to generate Ed25519 key pair for Mercado Pago Payouts API
const { privateKey, publicKey } = await crypto.subtle.generateKey(
  'Ed25519',
  true,
  ['sign', 'verify']
);

// Export keys
const privRaw = await crypto.subtle.exportKey('pkcs8', privateKey);
const pubRaw = await crypto.subtle.exportKey('spki', publicKey);

// Convert to base64
const privB64 = btoa(String.fromCharCode(...new Uint8Array(privRaw)));
const pubB64 = btoa(String.fromCharCode(...new Uint8Array(pubRaw)));

// Format as PEM
const formatPEM = (b64: string, type: string) => {
  const lines = b64.match(/.{1,64}/g)?.join('\n') ?? b64;
  return `-----BEGIN ${type}-----\n${lines}\n-----END ${type}-----\n`;
};

const privPEM = formatPEM(privB64, 'PRIVATE KEY');
const pubPEM = formatPEM(pubB64, 'PUBLIC KEY');

console.log('=== PRIVATE KEY (store as Supabase secret: MP_PRIVATE_KEY) ===');
console.log(privPEM);
console.log('\n=== PUBLIC KEY (send this to Mercado Pago support) ===');
console.log(pubPEM);

// Save to files
await Deno.writeTextFile('mpprivate.pem', privPEM);
await Deno.writeTextFile('mppublic.pem', pubPEM);
await Deno.writeTextFile('private_key_base64.txt', privB64);

console.log('\n✅ Keys saved to: mpprivate.pem, mppublic.pem, private_key_base64.txt');
console.log('⚠️  Keep mpprivate.pem SECURE and NEVER commit it to git!');
