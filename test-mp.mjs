import fetch from 'node-fetch';

async function testMercadoPago() {
    const accessToken = 'TEST-1372779075261247-021215-9021c2c2d467a3b361a66594b4248518-38982421';

    // Trying the same payload as the checkout
    let paymentData = {
        transaction_amount: 100.50,
        token: 'ff8080814c11e237014c1ff593b57b4d', // Dummy token
        description: `Pedido Teste Local #123`,
        installments: 1,
        payment_method_id: 'master',
        payer: {
            email: `test_user_789456123@testuser.com`,
            first_name: 'Comprador',
            last_name: 'Teste',
            identification: {
                type: 'CPF',
                number: '19119119100'
            }
        },
        external_reference: '123'
    };

    console.log('Sending payload:', JSON.stringify(paymentData, null, 2));

    try {
        const response = await fetch('https://api.mercadopago.com/v1/payments', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'X-Idempotency-Key': `payment_test_${Date.now()}`
            },
            body: JSON.stringify(paymentData)
        });

        const data = await response.json();
        console.log('Response Status:', response.status);
        console.log('Response Data:', JSON.stringify(data, null, 2));
    } catch (error) {
        console.error('Fetch error:', error);
    }
}

testMercadoPago();
