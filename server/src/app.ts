
import express from "express";
import { toNodeHandler } from "better-auth/node";
import { getAuth } from "./config/auth.js";
import categoryRouter from "./modules/category/category.route.js";
import collectionAreaRouter from "./modules/collection-area/collection-area.route.js";
import operatorRouter from "./modules/operator/operator.route.js";

const app = express();

app.all("/api/auth/*splat", async (req, res, next) => {
  try {
    await toNodeHandler(getAuth())(req, res);
  } catch (error) {
    next(error);
  }
});

app.use(express.json());

// Health check
app.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "NUVYRA API is running",
  });
});

// Category routes
app.use("/api/categories", categoryRouter);

// Collection area routes
app.use("/api/collection-areas", collectionAreaRouter);

// Operator routes
app.use("/api/operators", operatorRouter);

export default app;
