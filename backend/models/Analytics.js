import mongoose from 'mongoose';

const analyticsSchema = new mongoose.Schema({
  videoId: { type: String, required: true, unique: true },
  videoName: String,
  sourceType: { type: String, enum: ['upload', 'live'], default: 'upload' },
  status: { type: String, default: 'queued' },
  progress: { type: Number, default: 0 },
  videoPath: String,
  intervalData: [mongoose.Schema.Types.Mixed],
  summary: {
    totalPeople: Number,
    footfall: Number,
    analyzableCount: Number,
    engagedPeople: Number,
    engaged: Number,
    non_engaged: Number,
    engagementRate: Number,
    engagement_rate: Number,
    outdoorTRP: Number,
    attentionRate: Number,
    avgDwellTime: Number,
    dominantAgeGroup: String,
    maleCount: Number,
    femaleCount: Number,
    malePercentage: Number,
    femalePercentage: Number,
    peakCrowdDensity: Number,
    // New fields
    miscellaneousCount: Number,
    miscReasons: mongoose.Schema.Types.Mixed,
    trpScore: Number,
    trpBreakdown: mongoose.Schema.Types.Mixed,
    repeatViewers: Number
  },
  error: String,
  createdAt: { type: Date, default: Date.now },
  completedAt: Date
});

const Analytics = mongoose.model('Analytics', analyticsSchema);
export default Analytics;
