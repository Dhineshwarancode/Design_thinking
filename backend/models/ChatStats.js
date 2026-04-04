import mongoose from 'mongoose';

const ChatStatsSchema = new mongoose.Schema({
  date: { type: String, required: true }, // 'today' or 'yesterday'
  footfall: { type: Number, required: true },
  engagement: { type: Number, required: true },
  male: { type: Number, required: true },
  female: { type: Number, required: true },
  ageGroups: {
    '18-25': { type: Number, default: 0 },
    '26-40': { type: Number, default: 0 },
    '40+': { type: Number, default: 0 }
  },
  peakHours: [{ type: String }],
  isToday: { type: Boolean, default: false }
}, { timestamps: true });

const ChatStats = mongoose.model('ChatStats', ChatStatsSchema);

export default ChatStats;
