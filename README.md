# Crowd-Based Outdoor Advertising Analytics

A full-stack platform for advertiser-grade billboard analytics (TRP-like system).

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- Python 3.9+
- MongoDB Atlas account (connection string already configured)

### 1. Backend Setup
```bash
cd backend
npm install
npm start
```
Server runs on http://localhost:5000

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Opens at http://localhost:5173

### 3. AI Service Setup (Optional - for video analysis)
```bash
cd ai_service
pip install -r requirements.txt
python main.py
```
Runs on http://localhost:5001

> ⚠️ First run downloads YOLOv8 and DeepFace models (~100MB)

## 📁 Project Structure
```
├── frontend/         # React + TailwindCSS
├── backend/          # Node.js + Express + Socket.IO
├── ai_service/       # Python (YOLOv8 + DeepFace)
└── sample_analytics.json
```

## 🎯 Features
- **Video Upload**: Process recorded footage with progress tracking
- **Live Feed**: Real-time webcam/IP camera analysis
- **Dashboard**: TRP metrics, charts, and demographics
- **History**: Searchable analytics records table

## 📊 Metrics Provided
- Total Footfall & Engaged Viewers
- Outdoor TRP (Engaged ÷ Total × 100)
- Age Group Distribution
- Gender Ratio
- Engagement Classification (Glance/Viewed/Engaged/Highly Engaged)
- Peak Hours & Dwell Time

## 🛠️ Tech Stack
- **Frontend**: React, TailwindCSS, Recharts, Socket.IO Client
- **Backend**: Express, MongoDB, Socket.IO
- **AI**: YOLOv8, DeepFace, OpenCV
