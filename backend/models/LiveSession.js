import mongoose from 'mongoose';

const liveSessionSchema = new mongoose.Schema({
  sessionId: { type: String, required: true, unique: true },
  sourceType: { type: String, default: 'live' },
  intervalData: [mongoose.Schema.Types.Mixed],
  latestData: mongoose.Schema.Types.Mixed,
  lastUpdated: { type: Date, default: Date.now },
  createdAt: { type: Date, default: Date.now }
});

const LiveSession = mongoose.model('LiveSession', liveSessionSchema);
export default LiveSession;
