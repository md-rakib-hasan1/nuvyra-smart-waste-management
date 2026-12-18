
import "dotenv/config";
import { setServers } from "node:dns";
import mongoose from "mongoose";

// Configure DNS for MongoDB SRV lookup
setServers(["1.1.1.1", "8.8.8.8"]);

const MONGODB_URI = process.env.MONGODB_URI;

export const connectDatabase = async (): Promise<void> => {
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is not defined in environment variables");
  }

  await mongoose.connect(MONGODB_URI);

  console.log("MongoDB connected successfully");
};
