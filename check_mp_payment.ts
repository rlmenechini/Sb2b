
import { MercadoPagoConfig, Payment } from 'mercadopago';

async function checkPayment() {
    const client = new MercadoPagoConfig({ accessToken: 'APP_USR-3669159960327426-030310-a84968dc8cf6cbb9f18c4002388a83e7-1190927316' });
    const payment = new Payment(client);

    try {
        const result = await payment.get({ id: '148930731713' });
        console.log('--- PAYMENT DATA START ---');
        console.log(JSON.stringify(result, null, 2));
        console.log('--- PAYMENT DATA END ---');
    } catch (error) {
        console.error('Error:', error);
    }
}

checkPayment();
