import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { initDatabase, getDbMode } from './config/db.js';
import { autoSeedDatabase } from './config/autoSeed.js';
import connectMongo, { isMongoConnected } from './config/mongo.js';
import { buildRagIndex, getRagTelemetry } from './services/ragService.js';
import quizRoutes from './routes/quizRoutes.js';
import domainRoutes from './routes/domainRoutes.js';
import contentRoutes from './routes/contentRoutes.js';
import interviewRoutes from './routes/interviewRoutes.js';
import recommendationRoutes from './routes/recommendationRoutes.js';
import authRoutes from './routes/authRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import ragRoutes from './routes/ragRoutes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Diagnostic logging
app.use((req, res, next) => {
  if (req.method !== 'GET') {
    console.log(`${req.method} ${req.url}`);
  }
  next();
});

await initDatabase();
await connectMongo();
await autoSeedDatabase();
await buildRagIndex();

app.use('/api/quizzes', quizRoutes);
app.use('/api/domains', domainRoutes);
app.use('/api/content', contentRoutes);
app.use('/api/interviews', interviewRoutes);
app.use('/api/recommendations', recommendationRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/rag', ragRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'Server running',
    dbMode: getDbMode(),
    mongoConnected: isMongoConnected(),
    rag: getRagTelemetry(),
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
