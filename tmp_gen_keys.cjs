const crypto = require('crypto');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
});

console.log('---PUBLIC_KEY_START---');
console.log(publicKey);
console.log('---PUBLIC_KEY_END---');
console.log('---PRIVATE_KEY_START---');
console.log(privateKey);
console.log('---PRIVATE_KEY_END---');
