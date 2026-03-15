const { MongoClient } = require('mongodb');
const https = require('https');

const uri = "mongodb+srv://dhinestart_db_user:OOKOxNUSXs7B0OjS@cluster0.yt73bis.mongodb.net/?appName=Cluster0";

async function getPublicIP() {
    return new Promise((resolve, reject) => {
        https.get('https://api.ipify.org?format=json', (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data).ip);
                } catch (e) {
                    resolve('Unknown');
                }
            });
        }).on('error', err => resolve('Unknown'));
    });
}

async function run() {
    console.log("🔍 Checking Environment...");
    const ip = await getPublicIP();
    console.log(`🌍 YOUR PUBLIC IP: ${ip}`);
    console.log("-------------------------------------------------");
    console.log("👉 Go to MongoDB Atlas -> Network Access");
    console.log(`👉 Add this IP address: ${ip}`);
    console.log("-------------------------------------------------");

    console.log("⏳ Attempting to connect to MongoDB...");
    const client = new MongoClient(uri, {
        tls: true,
        connectTimeoutMS: 5000
    });

    try {
        await client.connect();
        console.log("✅ SUCCESS! Connected to MongoDB Atlas.");
    } catch (err) {
        console.error("❌ CONNECTION FAILED!");
        console.error(`Error Name: ${err.name}`);
        console.error(`Error Code: ${err.code}`);
        console.error(`Error Message: ${err.message}`);

        if (err.message.includes('SSL') || err.message.includes('stored')) {
            console.log("\n💡 DIAGNOSIS: SSL Handshake Failed.");
            console.log("   This confirms your IP is NOT whitelisted or a Firewall is blocking strict TLS.");
        }
    } finally {
        await client.close();
    }
}

run();
