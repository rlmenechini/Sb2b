const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpYXQiOjE3NzI1NDk5NjcsInN1YiI6IjU1WGN3RUZMTFJVbnphSUcxZ3k2Y2NEZU9wOTMifQ.X-5gzcWV0kdn5mq1efp3d0fZ7ee9dVRPjkPB_BfqwW8';
const labelId = '01KNQ0FKEV1Z8J7T1S9MAEPTSP';

async function test() {
    // Tenta V0 order info
    try {
        const res = await fetch(`https://api.superfrete.com/api/v0/order/info/${labelId}`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/json'
            }
        });
        console.log("V0 Order Info Status:", res.status);
        const data = await res.json();
        console.log("V0 Order Info Data:", JSON.stringify(data, null, 2));
    } catch (e) {
        console.error("V0 Order Info Error:", e);
    }

    // Tenta V0 tag
    try {
        const res = await fetch(`https://api.superfrete.com/api/v0/tag/${labelId}`, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Accept': 'application/json'
            }
        });
        console.log("V0 Tag Status:", res.status);
        const data = await res.json();
        console.log("V0 Tag Data:", JSON.stringify(data, null, 2));
    } catch (e) {
        console.error("V0 Tag Error:", e);
    }
}

test();
