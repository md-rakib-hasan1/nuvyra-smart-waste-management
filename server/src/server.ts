
import "dotenv/config";
import app from "./app.js";
import { connectAuthDatabase } from "./config/auth.js";
import { connectDatabase } from "./config/database.js";

const PORT = process.env.PORT || 5000;

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();
    await connectAuthDatabase();

    const server = app.listen(PORT);
    server.on("error", (error) => {
      console.error("HTTP server failed:", error);
      process.exit(1);
    });

    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });

    console.log(`NUVYRA server running on port ${PORT}`);
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();
