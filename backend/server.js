import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import https from 'https';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

// Import Mongoose config and models
import connectDB from './config/db.js';
import Analytics from './models/Analytics.js';
import LiveSession from './models/LiveSession.js';
import ChatStats from './models/ChatStats.js';

// Load environment variables
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Helper to get public IP
function getPublicIP() {
  return new Promise((resolve) => {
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
    }).on('error', () => resolve('Unknown'));
  });
}

// Environment Configuration
const PORT = process.env.PORT || 5000;
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:5001';

// Initialize Express App
const app = express();
const server = http.createServer(app);

// Socket.IO Configuration with CORS
const io = new Server(server, {
  cors: {
    origin: ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://localhost:5174', 'http://127.0.0.1:5174'],
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://localhost:5174', 'http://127.0.0.1:5174'],
  credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer Configuration for video uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ['video/mp4', 'video/avi', 'video/x-msvideo', 'video/quicktime', 'video/webm'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only MP4, AVI, MOV, and WebM are allowed.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 500 * 1024 * 1024 } // 500MB limit
});

// API ROUTES
// ============================================

/**
 * Health Check
 */
app.get('/', (req, res) => {
  res.send(`
    <div style="font-family: sans-serif; text-align: center; padding: 50px;">
      <h1>🚀 Backend is Running!</h1>
      <p>Crowd-Based Outdoor Advertising Analytics API</p>
      <p>Status: Connected to MongoDB Atlas (via Mongoose)</p>
    </div>
  `);
});

// Serve uploads statically
app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    mode: 'production',
    timestamp: new Date().toISOString(),
    mongodb: 'connected'
  });
});

// Store processing jobs in memory (for tracking; use Redis in production)
const processingJobs = new Map();

/**
 * POST /api/upload - Upload video for processing
 */
app.post('/api/upload', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No video file provided' });
    }

    const videoId = uuidv4();
    const videoName = req.file.originalname;
    const extension = path.extname(videoName);
    const newFileName = `${videoId}${extension}`;
    const newPath = path.join(uploadsDir, newFileName);

    // Rename file to match videoId for consistency
    fs.renameSync(req.file.path, newPath);
    const videoPath = newPath;

    // Create job record
    const job = {
      videoId,
      videoName,
      videoPath,
      status: 'queued',
      progress: 0,
      createdAt: new Date(),
      sourceType: 'upload'
    };

    processingJobs.set(videoId, job);

    // Insert initial record in Database
    const initialRecord = {
      videoId,
      videoName,
      videoPath, // Stored in DB for persistent linkage
      sourceType: 'upload',
      status: 'queued',
      intervalData: [],
      summary: null,
      createdAt: new Date()
    };

    await Analytics.create(initialRecord);

    // Emit job created event
    io.emit('job:created', { videoId, status: 'queued', videoName });

    // Trigger AI service asynchronously
    triggerAIProcessing(videoId, videoPath, videoName);

    res.status(201).json({
      success: true,
      videoId,
      message: 'Video uploaded successfully. Processing started.',
      status: 'queued'
    });

  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to upload video', details: error.message });
  }
});

/**
 * Trigger AI Processing (async)
 */
async function triggerAIProcessing(videoId, videoPath, videoName) {
  try {
    // Update status to processing
    if (processingJobs.has(videoId)) {
      processingJobs.get(videoId).status = 'processing';
    }
    io.emit('job:status', { videoId, status: 'processing', progress: 0 });

    // Update status in DB
    await Analytics.updateOne(
      { videoId },
      { $set: { status: 'processing' } }
    );

    // Call AI service
    const response = await fetch(`${AI_SERVICE_URL}/process`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId, videoPath, videoName })
    });

    if (!response.ok) {
      throw new Error(`AI service error: ${response.statusText}`);
    }

    console.log(`✅ AI processing started for video: ${videoId}`);
  } catch (error) {
    console.error(`❌ AI processing trigger failed for ${videoId}:`, error.message);

    if (processingJobs.has(videoId)) {
      processingJobs.get(videoId).status = 'error';
      processingJobs.get(videoId).error = error.message;
    }

    io.emit('job:status', { videoId, status: 'error', error: error.message });

    await Analytics.updateOne(
      { videoId },
      { $set: { status: 'error', error: error.message } }
    );
  }
}

/**
 * POST /api/analytics - Receive analytics from Python AI service
 */
app.post('/api/analytics', async (req, res) => {
  try {
    const { videoId, intervalData, summary, status, error } = req.body;
    console.log(`📡 Analytics update for ${videoId}: Status=${status}`);
    if (status === 'error') {
      console.error(`❌ AI Reporting Error: ${error}`);
    }

    if (!videoId) {
      return res.status(400).json({ error: 'videoId is required' });
    }

    // Update processing job
    if (processingJobs.has(videoId)) {
      processingJobs.get(videoId).status = status || 'completed';
    }

    // Update database
    await Analytics.updateOne(
      { videoId },
      {
        $set: {
          intervalData: intervalData || [],
          summary: summary || null,
          status: status || 'completed',
          completedAt: new Date()
        }
      }
    );

    // Emit real-time update
    io.emit('analytics:update', { videoId, intervalData, summary, status });
    io.emit('job:status', { videoId, status: status || 'completed' });

    res.json({ success: true, message: 'Analytics received and stored' });

  } catch (error) {
    console.error('Analytics storage error:', error);
    res.status(500).json({ error: 'Failed to store analytics' });
  }
});

/**
 * POST /api/analytics/progress - Receive progress updates from AI service
 */
app.post('/api/analytics/progress', async (req, res) => {
  try {
    const { videoId, progress, currentFrame, totalFrames } = req.body;

    if (processingJobs.has(videoId)) {
      processingJobs.get(videoId).progress = progress;
    }

    io.emit('job:progress', { videoId, progress, currentFrame, totalFrames });

    res.json({ success: true });

  } catch (error) {
    console.error('Progress update error:', error);
    res.status(500).json({ error: 'Failed to update progress' });
  }
});

/**
 * GET /api/analytics - Fetch all analytics records
 */
app.get('/api/analytics', async (req, res) => {
  try {
    const { limit = 50, skip = 0, sourceType } = req.query;

    const query = {};
    if (sourceType) query.sourceType = sourceType;

    const analytics = await Analytics.find(query)
      .sort({ createdAt: -1 })
      .skip(parseInt(skip))
      .limit(parseInt(limit));

    const total = await Analytics.countDocuments(query);

    res.json({
      success: true,
      data: analytics,
      total,
      limit: parseInt(limit),
      skip: parseInt(skip)
    });

  } catch (error) {
    console.error('Fetch analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

/**
 * Aliases for Video Dashboard
 */
app.get('/api/videos', async (req, res) => {
  try {
    const analytics = await Analytics.find({ sourceType: 'upload' }).sort({ createdAt: -1 });
    res.json({ success: true, data: analytics });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/videos/:id', async (req, res) => {
  const { id } = req.params;
  try {
    let analytics = await Analytics.findOne({ videoId: id });
    
    // Try finding by internal MongoDB ID if videoId fails
    if (!analytics && mongoose.Types.ObjectId.isValid(id)) {
      analytics = await Analytics.findById(id);
    }

    // Fallback for Demo/Test IDs (starts with vid-)
    if (!analytics && id.startsWith('vid-')) {
      analytics = await Analytics.findOne({ sourceType: 'upload' }).sort('-createdAt');
      if (!analytics) {
        // Return structured mock data if DB is completely empty
        return res.json({
          success: true,
          data: {
            videoId: id,
            videoName: `Demo: ${id.replace('vid-', '').toUpperCase()}`,
            summary: { 
              totalPeople: 150, engagedPeople: 65, engagementRate: 43.3, 
              avgDwellTime: 18, dominantAgeGroup: '26-35', malePercentage: 60 
            },
            intervalData: Array.from({ length: 12 }, (_, i) => ({ 
              time: i * 5, 
              count: 10 + Math.floor(Math.random() * 10), 
              engagedCount: 4 + Math.floor(Math.random() * 5) 
            }))
          }
        });
      }
    }

    if (!analytics) return res.status(404).json({ error: 'Video not found' });
    
    // Generate video URL
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    let videoUrl = null;

    if (analytics.videoPath && fs.existsSync(analytics.videoPath)) {
      videoUrl = `${baseUrl}/uploads/${path.basename(analytics.videoPath)}`;
    } else {
      // Robust Fallback: Search for any file in uploads starting with videoId
      try {
        const files = fs.readdirSync(uploadsDir);
        const match = files.find(f => f.startsWith(id) || (analytics.videoId && f.startsWith(analytics.videoId)));
        if (match) {
          videoUrl = `${baseUrl}/uploads/${match}`;
        }
      } catch (err) {
        console.error('Video URL generation fallback failed:', err);
      }
    }
    
    res.json({ 
      success: true, 
      data: {
        ...analytics.toObject(),
        videoUrl
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/analytics/:id - Fetch specific video analytics
 */
app.get('/api/analytics/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const analytics = await Analytics.findOne({ videoId: id });

    if (!analytics) {
      return res.status(404).json({ error: 'Analytics not found' });
    }

    res.json({ success: true, data: analytics });

  } catch (error) {
    console.error('Fetch analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});


/**
 * POST /api/livefeed - Receive live frame analytics
 */
app.post('/api/livefeed', async (req, res) => {
  try {
    const { sessionId, frameData, timestamp } = req.body;

    if (!sessionId || !frameData) {
      return res.status(400).json({ error: 'sessionId and frameData are required' });
    }

    await LiveSession.findOneAndUpdate(
      { sessionId },
      {
        $push: {
          intervalData: {
            $each: [{ ...frameData, timestamp: new Date(timestamp) }],
            $slice: -1000 // Keep last 1000 frames
          }
        },
        $set: {
          lastUpdated: new Date(),
          latestData: frameData
        },
        $setOnInsert: {
          sessionId,
          sourceType: 'live',
          createdAt: new Date()
        }
      },
      { upsert: true }
    );

    // Emit real-time update to all connected clients
    io.emit('livefeed:update', { sessionId, frameData, timestamp });

    res.json({ success: true });

  } catch (error) {
    console.error('Live feed error:', error);
    res.status(500).json({ error: 'Failed to process live feed data' });
  }
});

/**
 * GET /api/livefeed/:sessionId - Get live session data
 */
app.get('/api/livefeed/:sessionId', async (req, res) => {
  try {
    const session = await LiveSession.findOne({ sessionId });

    if (!session) {
      return res.status(404).json({ error: 'Live session not found' });
    }

    res.json({ success: true, data: session });

  } catch (error) {
    console.error('Fetch live session error:', error);
    res.status(500).json({ error: 'Failed to fetch live session' });
  }
});

/**
 * GET /api/jobs - Get all processing jobs status
 */
app.get('/api/jobs', (req, res) => {
  const jobs = Array.from(processingJobs.values());
  res.json({ success: true, data: jobs });
});

/**
 * GET /api/dashboard/summary - Get aggregated dashboard metrics
 */
app.get('/api/dashboard/summary', async (req, res) => {
  try {
    const totalVideos = await Analytics.countDocuments({ status: 'completed' });

    const pipeline = [
      { $match: { status: 'completed', summary: { $exists: true, $ne: null } } },
      {
        $group: {
          _id: null,
          totalFootfall: { $sum: { $ifNull: ['$summary.footfall', '$summary.totalPeople'] } },
          totalEngaged: { $sum: { $ifNull: ['$summary.engaged', '$summary.engagedPeople'] } },
          avgEngagementRate: { $avg: { $ifNull: ['$summary.engagement_rate', '$summary.engagementRate'] } },
          avgTrpScore: { $avg: '$summary.trpScore' },
          totalMiscellaneous: { $sum: '$summary.miscellaneousCount' },
          totalRepeatViewers: { $sum: '$summary.repeatViewers' },
          maxPeakDensity: { $max: '$summary.peakCrowdDensity' }
        }
      }
    ];

    const aggregateResult = await Analytics.aggregate(pipeline);
    const summary = aggregateResult[0] || {
      totalFootfall: 0, totalEngaged: 0, avgEngagementRate: 0,
      avgTrpScore: 0, totalMiscellaneous: 0, totalRepeatViewers: 0, maxPeakDensity: 0
    };

    res.json({
      success: true,
      data: {
        totalVideosAnalyzed: totalVideos,
        totalFootfall: summary.totalFootfall || 0,
        totalEngaged: summary.totalEngaged || 0,
        avgEngagementRate: (summary.avgEngagementRate || 0).toFixed(2),
        outdoorTRP: (summary.avgTrpScore || 0).toFixed(2),
        totalMiscellaneous: summary.totalMiscellaneous || 0,
        totalRepeatViewers: summary.totalRepeatViewers || 0,
        maxPeakDensity: summary.maxPeakDensity || 0
      }
    });

  } catch (error) {
    console.error('Dashboard summary error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard summary' });
  }
});

/**
 * POST /api/chat - AI Chatbot NLP Integration
 */
app.post('/api/chat', async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) return res.status(400).json({ error: 'Message required' });

    const lowerMessage = message.toLowerCase();
    
    // Dynamically Fetch from actual Analytics model
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const yesterdayStart = new Date(todayStart);
    yesterdayStart.setDate(yesterdayStart.getDate() - 1);

    const todayRecords = await Analytics.find({ createdAt: { $gte: todayStart } });
    const yesterdayRecords = await Analytics.find({ createdAt: { $gte: yesterdayStart, $lt: todayStart } });

    const aggregateStats = (records) => {
      if (records.length === 0) return null;
      let footfall = 0; let engagement = 0; let male = 0; let female = 0;
      let ageGroups = {};
      
      records.forEach(r => {
        if (r.summary) {
          footfall += r.summary.footfall || r.summary.totalPeople || 0;
          engagement += r.summary.engaged || r.summary.engagedPeople || 0;
          male += r.summary.maleCount || 0;
          female += r.summary.femaleCount || 0;
          
          if (r.summary.dominantAgeGroup) {
            ageGroups[r.summary.dominantAgeGroup] = (ageGroups[r.summary.dominantAgeGroup] || 0) + 1;
          }
        }
      });
      
      let topAge = "Unknown";
      let topAgeCount = 0;
      for (const [age, count] of Object.entries(ageGroups)) {
        if (count > topAgeCount) { topAge = age; topAgeCount = count; }
      }
      
      return { footfall, engagement, male, female, topAge, count: records.length };
    };

    const todayStats = aggregateStats(todayRecords);
    const yesterdayStats = aggregateStats(yesterdayRecords);

    let botResponse = '';

    // 1. "What happened today?"
    if (lowerMessage.includes('today') || lowerMessage.includes('happen') || lowerMessage.includes('analysis')) {
      if (!todayStats) {
        botResponse = "You haven't uploaded or processed any videos today! Please upload a video to generate today's insights.";
      } else {
        botResponse = `Here is the summary based on your **${todayStats.count}** video(s) today:
- **Total Footfall**: ${todayStats.footfall}
- **Engagement**: ${todayStats.engagement} (Engagement Rate: ${((todayStats.engagement / (todayStats.footfall || 1)) * 100).toFixed(1)}%)
- **Demographics**: ${todayStats.male} Males, ${todayStats.female} Females.
- **Top Age Group**: ${todayStats.topAge}

${yesterdayStats ? `Compared to yesterday (**${yesterdayStats.footfall}** footfall), we are ${todayStats.footfall >= yesterdayStats.footfall ? 'doing better' : 'seeing a drop'}.` : 'No data from yesterday to compare.'}`;
      }
    }
    // 2. "Yesterday"
    else if (lowerMessage.includes('yesterday')) {
      if (!yesterdayStats) {
        botResponse = "There is no video data recorded from yesterday inside the dashboard.";
      } else {
        botResponse = `Yesterday, your system processed **${yesterdayStats.count}** video(s).
- **Total Footfall**: ${yesterdayStats.footfall}
- **Engagement**: ${yesterdayStats.engagement}
- **Top Age Group**: ${yesterdayStats.topAge}`;
      }
    }
    // 3. "How did my ad perform?"
    else if (lowerMessage.includes('perform') || lowerMessage.includes('ad')) {
      if (!todayStats && !yesterdayStats) {
        botResponse = "We need some uploaded videos to analyze your ad's performance reliably. Upload one today!";
      } else {
        let stats = todayStats || yesterdayStats;
        let timingWord = todayStats ? 'today' : 'recently';
        botResponse = `Your ad performance ${timingWord} reached **${stats.engagement} highly engaged users** out of ${stats.footfall} total footfall. 
        
Engagement was driven largely by **${stats.topAge}**, with ${stats.male > stats.female ? 'more males' : 'more females'} showing interest.`;
      }
    }
    // 4. Ad Improvement Suggestions
    else if (lowerMessage.includes('suggest') || lowerMessage.includes('improve')) {
      botResponse = `To improve your ad performance, carefully check your Demographics and Focus Age Group in the main dashboard. If your most engaged age group is young, ensure your ad creative speaks to them dynamically!\n\nAlso, uploading more videos directly helps me calculate dense metrics for better suggestions!`;
    }
    // Default smart response
    else {
      botResponse = "I'm your Billboard Insights AI! You can ask me things like 'What happened today?', 'What were yesterday's stats?', or 'How did my ad perform?'.";
    }

    // Simulate slight delay for natural feeling
    setTimeout(() => {
      res.json({ success: true, reply: botResponse });
    }, 800);

  } catch (error) {
    console.error('Chat API Error:', error);
    res.status(500).json({ error: 'Chatbot processing failed' });
  }
});

// ============================================
// SOCKET.IO EVENTS
// ============================================

io.on('connection', (socket) => {
  console.log(`🔌 Client connected: ${socket.id}`);

  // Send current jobs status on connection
  socket.emit('jobs:list', Array.from(processingJobs.values()));

  socket.on('subscribe:job', (videoId) => {
    socket.join(`job:${videoId}`);
  });

  socket.on('subscribe:livefeed', (sessionId) => {
    socket.join(`livefeed:${sessionId}`);
  });

  socket.on('disconnect', () => {
    console.log(`🔌 Client disconnected: ${socket.id}`);
  });
});

// ============================================
// ERROR HANDLING
// ============================================

// Handle multer errors
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File too large. Maximum size is 500MB.' });
    }
    return res.status(400).json({ error: err.message });
  }
  next(err);
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error', details: err.message });
});

// ============================================
// SERVER STARTUP
// ============================================

async function startServer() {
  console.log('⏳ Checking network configuration...');
  try {
    const ip = await getPublicIP();
    console.log(`
╔════════════════════════════════════════════════════════════╗
║   YOUR PUBLIC IP: ${ip}                           
║   👉 WHITELIST THIS IP IN MONGODB ATLAS                    ║
╚════════════════════════════════════════════════════════════╝
    `);
  } catch (e) {
    console.log('⚠️ Could not detect public IP');
  }

  // Connect to Database
  await connectDB();

  server.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════════════════════════════╗
║   Crowd-Based Outdoor Advertising Analytics - Backend      ║
╠════════════════════════════════════════════════════════════╣
║   🚀 Server running on: http://localhost:${PORT}              ║
║   📊 Database: MongoDB Atlas (Mongoose)                    ║
║   🔌 Socket.IO: Enabled                                    ║
╚════════════════════════════════════════════════════════════╝
    `);
  });
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  await mongoose.connection.close();
  process.exit(0);
});

startServer();
