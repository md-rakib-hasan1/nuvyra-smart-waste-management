
import express from "express";
import categoryRouter from "./modules/category/category.route.js";

const app = express();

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

export default app;
