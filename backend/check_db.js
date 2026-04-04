import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const analyticsSchema = new mongoose.Schema({
  videoId: String,
  videoName: String
}, { strict: false });

const Analytics = mongoose.model('Analytics', analyticsSchema);

async function checkData() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to DB');
    const docs = await Analytics.find({}).limit(5);
    console.log('Sample Docs:');
    docs.forEach(d => {
      console.log(`_id: ${d._id}, videoId: ${d.videoId}, name: ${d.videoName}`);
    });
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkData();
