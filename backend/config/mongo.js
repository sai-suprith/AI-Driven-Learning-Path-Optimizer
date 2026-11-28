import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

let mongoConnected = false;

export const isMongoConnected = () => mongoConnected && mongoose.connection.readyState === 1;

const connectMongo = async () => {
  if (process.env.SKIP_MONGO === 'true') {
    console.log('MongoDB skipped (using embedded notification store)');
    return false;
  }

  try {
    const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/learning_optimizer';
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 2000,
      connectTimeoutMS: 2000,
    });
    mongoConnected = true;
    console.log('MongoDB connected successfully');
    return true;
  } catch (error) {
    mongoConnected = false;
    console.warn(`MongoDB unavailable (${error.message}). Using embedded SQL notification store.`);
    return false;
  }
};

export default connectMongo;
