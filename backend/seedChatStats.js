import mongoose from 'mongoose';
import dotenv from 'dotenv';
import connectDB from './config/db.js';
import ChatStats from './models/ChatStats.js';

dotenv.config();

const seedData = async () => {
  try {
    await connectDB();
    
    console.log('Clearing existing ChatStats dummy data...');
    await ChatStats.deleteMany({});
    
    console.log('Inserting new ChatStats data...');
    const stats = [
      {
        date: 'today',
        footfall: 120,
        engagement: 85,
        male: 70,
        female: 50,
        ageGroups: { '18-25': 60, '26-40': 40, '40+': 20 },
        peakHours: ['6PM-9PM'],
        isToday: true
      },
      {
        date: 'yesterday',
        footfall: 150,
        engagement: 90,
        male: 80,
        female: 70,
        ageGroups: { '18-25': 80, '26-40': 50, '40+': 20 },
        peakHours: ['5PM-7PM'],
        isToday: false
      }
    ];
    
    await ChatStats.insertMany(stats);
    console.log('✅ ChatStats seeded successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error seeding ChatStats:', error);
    process.exit(1);
  }
};

seedData();
