import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const analyticsSchema = new mongoose.Schema({
  videoId: String,
  videoName: String,
  intervalData: Array,
  summary: Object
}, { strict: false });

const Analytics = mongoose.model('Analytics', analyticsSchema);

async function checkData() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    const doc = await Analytics.findOne({ videoId: '42eedbb1-5135-4476-8719-36953abbe364' });
    if (doc) {
        console.log('SUMMARY:', JSON.stringify(doc.summary, null, 2));
        console.log('INTERVAL DATA SAMPLE:', JSON.stringify(doc.intervalData?.slice(0, 3), null, 2));
        console.log('VIDEO PATH:', doc.videoPath);
    } else {
        console.log('Doc not found');
    }
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

checkData();
