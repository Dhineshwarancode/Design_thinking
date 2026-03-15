/**
 * Crowd-Based Outdoor Advertising Analytics - Backend Server
 * Production-ready Express server with Socket.IO for real-time updates
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { MongoClient } = require('mongodb');
const https = require('https');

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
const MONGO_URI = process.env.MONGO_URI || 'mongodb+srv://dhinestart_db_user:OOKOxNUSXs7B0OjS@cluster0.yt73bis.mongodb.net/?appName=Cluster0';
const DB_NAME = 'crowd_analytics';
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

// MongoDB Client
let db;
let DEMO_MODE = false;
// memoryStore is defined later with persistence

const mongoClient = new MongoClient(MONGO_URI, {
  tls: true,
  tlsAllowInvalidCertificates: true, // Bypass SSL errors for troubleshooting
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 10000
});

// Connect to MongoDB
async function connectToMongoDB() {
  try {
    await mongoClient.connect();
    db = mongoClient.db(DB_NAME);
    DEMO_MODE = false;
    console.log('✅ Connected to MongoDB Atlas successfully');

    // Create indexes for better query performance
    await db.collection('analytics').createIndex({ videoId: 1 });
    await db.collection('analytics').createIndex({ createdAt: -1 });
    await db.collection('analytics').createIndex({ sourceType: 1 });
    console.log('✅ Database indexes created');
  } catch (error) {
    DEMO_MODE = true;

    // Check for common SSL/Network errors
    if (error.message.includes('SSL') || error.message.includes('ECONNREFUSED')) {
      console.log('⚠️  MongoDB connection skipped (SSL/Network restricted).');
    } else {
      console.warn('⚠️  MongoDB connection failed:', error.message);
    }
    console.log('📦 Switched to DEMO MODE with sample data (Fully Functional)');
    console.log('ℹ️  To use real DB: Whitelist IP in MongoDB Atlas Network Access');
  }
}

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

// Store processing jobs in memory (for demo; use Redis in production)
const processingJobs = new Map();

// Persistence for Demo Mode
const demoDataPath = path.join(__dirname, 'demo_data.json');

const loadDemoData = () => {
  try {
    if (fs.existsSync(demoDataPath)) {
      const data = JSON.parse(fs.readFileSync(demoDataPath, 'utf8'));
      console.log('📦 Loaded demo data from disk');
      return data;
    }
  } catch (e) {
    console.error('Failed to load demo data:', e);
  }
  return { analytics: [], live_sessions: [] };
};

const saveDemoData = () => {
  try {
    fs.writeFileSync(demoDataPath, JSON.stringify(memoryStore, null, 2));
  } catch (e) {
    console.error('Failed to save demo data:', e);
  }
};

let memoryStore = loadDemoData();
// Ensure live_sessions is always initialized
if (!memoryStore.live_sessions) {
  memoryStore.live_sessions = [];
}
if (memoryStore.analytics.length === 0) {
  // Add one sample record for UI testing
  memoryStore.analytics.push({
    videoId: 'sample-1',
    videoName: 'Market_Square_Demo.mp4',
    status: 'completed',
    summary: {
      totalPeople: 145,
      engagedPeople: 82,
      engagementRate: 56.5,
      outdoorTRP: 56.5,
      attentionRate: 78.2,
      avgDwellTime: 4.5,
      dominantAgeGroup: '26-35',
      malePercentage: 48,
      femalePercentage: 52
    },
    createdAt: new Date().toISOString()
  });
}
// Save on exit
process.on('SIGTERM', () => { saveDemoData(); process.exit(); });

// Also save periodically or on update
const saveInterval = setInterval(saveDemoData, 10000); // Save every 10s

// ============================================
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
      <p>Status: ${DEMO_MODE ? 'Demo Mode (In-Memory)' : 'Connected to MongoDB'}</p>
    </div>
  `);
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'healthy',
    mode: DEMO_MODE ? 'demo' : 'production',
    timestamp: new Date().toISOString(),
    mongodb: db ? 'connected' : 'disconnected'
  });
});

/**
 * POST /api/upload - Upload video for processing
 */
app.post('/api/upload', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No video file provided' });
    }

    const videoId = uuidv4();
    const videoPath = req.file.path;
    const videoName = req.file.originalname;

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

    // Insert initial record in MongoDB or Memory
    const initialRecord = {
      videoId,
      videoName,
      sourceType: 'upload',
      status: 'queued',
      intervalData: [],
      summary: null,
      createdAt: new Date()
    };

    if (DEMO_MODE) {
      memoryStore.analytics.push(initialRecord);
    } else {
      await db.collection('analytics').insertOne(initialRecord);
    }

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
    processingJobs.get(videoId).status = 'processing';
    io.emit('job:status', { videoId, status: 'processing', progress: 0 });

    // Update status in DB or Memory
    if (DEMO_MODE) {
      const job = memoryStore.analytics.find(j => j.videoId === videoId);
      if (job) job.status = 'processing';
    } else {
      await db.collection('analytics').updateOne(
        { videoId },
        { $set: { status: 'processing' } }
      );
    }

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

    processingJobs.get(videoId).status = 'error';
    processingJobs.get(videoId).error = error.message;

    io.emit('job:status', { videoId, status: 'error', error: error.message });

    if (DEMO_MODE) {
      const job = memoryStore.analytics.find(j => j.videoId === videoId);
      if (job) {
        job.status = 'error';
        job.error = error.message;
      }
    } else {
      await db.collection('analytics').updateOne(
        { videoId },
        { $set: { status: 'error', error: error.message } }
      );
    }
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

    // Update MongoDB or Memory
    if (DEMO_MODE) {
      const job = memoryStore.analytics.find(j => j.videoId === videoId);
      if (job) {
        job.intervalData = intervalData || [];
        job.summary = summary || null;
        job.status = status || 'completed';
        job.completedAt = new Date();
      }
    } else {
      await db.collection('analytics').updateOne(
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
    }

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

    let analytics = [];
    let total = 0;

    if (DEMO_MODE) {
      let filtered = memoryStore.analytics;
      if (sourceType) {
        filtered = filtered.filter(item => item.sourceType === sourceType);
      }
      // Sort by createdAt desc
      filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      total = filtered.length;
      analytics = filtered.slice(parseInt(skip), parseInt(skip) + parseInt(limit));
    } else {
      analytics = await db.collection('analytics')
        .find(query)
        .sort({ createdAt: -1 })
        .skip(parseInt(skip))
        .limit(parseInt(limit))
        .toArray();

      total = await db.collection('analytics').countDocuments(query);
    }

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
 * GET /api/analytics/:id - Fetch specific video analytics
 */
app.get('/api/analytics/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let analytics;

    if (DEMO_MODE) {
      analytics = memoryStore.analytics.find(item => item.videoId === id);
    } else {
      analytics = await db.collection('analytics').findOne({ videoId: id });
    }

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

    // Upsert live session data
    if (DEMO_MODE) {
      let session = memoryStore.live_sessions.find(s => s.sessionId === sessionId);
      if (!session) {
        session = {
          sessionId,
          sourceType: 'live',
          createdAt: new Date(),
          intervalData: [],
          lastUpdated: new Date(),
          latestData: frameData
        };
        memoryStore.live_sessions.push(session);
      }

      // Update session
      session.intervalData.push({ ...frameData, timestamp: new Date(timestamp) });
      if (session.intervalData.length > 1000) session.intervalData.shift(); // Keep last 1000
      session.lastUpdated = new Date();
      session.latestData = frameData;

    } else {
      await db.collection('live_sessions').updateOne(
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
    }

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
    const { sessionId } = req.params;
    let session;

    if (DEMO_MODE) {
      session = memoryStore.live_sessions.find(s => s.sessionId === sessionId);
    } else {
      session = await db.collection('live_sessions').findOne({ sessionId });
    }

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
    let totalVideos = 0;
    let summary = { totalFootfall: 0, totalEngaged: 0, avgEngagementRate: 0 };

    if (DEMO_MODE) {
      const completed = memoryStore.analytics.filter(a => a.status === 'completed' && a.summary);
      totalVideos = completed.length;
      if (totalVideos > 0) {
        summary.totalFootfall = completed.reduce((sum, item) => sum + (item.summary.totalPeople || 0), 0);
        summary.totalEngaged = completed.reduce((sum, item) => sum + (item.summary.engagedPeople || 0), 0);
        const totalRate = completed.reduce((sum, item) => sum + (item.summary.engagementRate || 0), 0);
        summary.avgEngagementRate = totalRate / totalVideos;
      }
    } else {
      totalVideos = await db.collection('analytics').countDocuments({ status: 'completed' });

      const pipeline = [
        { $match: { status: 'completed', summary: { $exists: true, $ne: null } } },
        {
          $group: {
            _id: null,
            totalFootfall: { $sum: '$summary.totalPeople' },
            totalEngaged: { $sum: '$summary.engagedPeople' },
            avgEngagementRate: { $avg: '$summary.engagementRate' }
          }
        }
      ];

      const aggregateResult = await db.collection('analytics').aggregate(pipeline).toArray();
      summary = aggregateResult[0] || summary;
    }

    res.json({
      success: true,
      data: {
        totalVideosAnalyzed: totalVideos,
        totalFootfall: summary.totalFootfall || 0,
        totalEngaged: summary.totalEngaged || 0,
        avgEngagementRate: (summary.avgEngagementRate || 0).toFixed(2),
        outdoorTRP: summary.totalFootfall > 0
          ? ((summary.totalEngaged / summary.totalFootfall) * 100).toFixed(2)
          : '0.00'
      }
    });

  } catch (error) {
    console.error('Dashboard summary error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard summary' });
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
║   your PUBLIC IP: ${ip}                           
║   👉 WHITELIST THIS IP IN MONGODB ATLAS                    ║
╚════════════════════════════════════════════════════════════╝
    `);
  } catch (e) {
    console.log('⚠️ Could not detect public IP');
  }

  await connectToMongoDB();

  server.listen(PORT, () => {
    console.log(`
╔════════════════════════════════════════════════════════════╗
║   Crowd-Based Outdoor Advertising Analytics - Backend      ║
╠════════════════════════════════════════════════════════════╣
║   🚀 Server running on: http://localhost:${PORT}              ║
║   📊 Database: MongoDB Atlas                               ║
║   🔌 Socket.IO: Enabled                                    ║
╚════════════════════════════════════════════════════════════╝
    `);
  });
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('\n🛑 Shutting down gracefully...');
  saveDemoData();
  await mongoClient.close();
  process.exit(0);
});

startServer();
