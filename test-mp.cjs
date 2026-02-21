const https = require('https');

async function testMercadoPago() {
    const accessToken = 'TEST-1372779075261247-021215-9021c2c2d467a3b361a66594b4248518-38982421';

    let paymentData = {
        transaction_amount: 100.50,
        token: 'ff8080814c11e237014c1ff593b57b4d',
        description: `Pedido Teste`,
        installments: 1,
        payment_method_id: 'master',
        payer: {
            email: `test_user_11223344@testuser.com`,
            first_name: 'Comprador',
            last_name: 'Teste',
            identification: {
                type: 'CPF',
                number: '19119119100'
            }
        },
        external_reference: '123'
    };

    const data = JSON.stringify(paymentData);

    const options = {
        hostname: 'api.mercadopago.com',
        port: 443,
        path: '/v1/payments',
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            'X-Idempotency-Key': `payment_test_${Date.now()}`
        }
    };

    const req = https.request(options, (res) => {
        let responseData = '';

        res.on('data', (chunk) => {
            responseData += chunk;
        });

        res.on('end', () => {
            console.log('Status Code:', res.statusCode);
            console.log('Response Body:', JSON.stringify(JSON.parse(responseData), null, 2));
        });
    });

    req.on('error', (e) => {
        console.error(e);
    });

    req.write(data);
    req.end();
}

testMercadoPago();
