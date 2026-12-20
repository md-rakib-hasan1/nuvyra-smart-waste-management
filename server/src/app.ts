
import express from "express";
import type { NextFunction, Request, Response } from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { getAuth } from "./config/auth.js";
import categoryRouter from "./modules/category/category.route.js";
import collectionAreaRouter from "./modules/collection-area/collection-area.route.js";
import { customerRegistrationSchema } from "./modules/customer/customer.validation.js";
import collectionRequestRouter from "./modules/collection-request/collection-request.route.js";
import operatorRouter from "./modules/operator/operator.route.js";
import paymentRouter from "./modules/payment/payment.route.js";
import notificationRouter from "./modules/notification/notification.route.js";
import imageUploadRouter from "./modules/upload/image-upload.route.js";
import recyclingAssistantRouter from "./modules/recycling-assistant/recycling-assistant.route.js";
import dashboardRouter from "./modules/dashboard/dashboard.route.js";
import { validateRequest } from "./middlewares/validate-request.js";

const app = express();

const developmentFrontendOrigin = "http://localhost:3000";

const buildAllowedOrigins = (): string[] => {
  const configuredOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  const allowedOrigins = new Set(configuredOrigins);

  if (process.env.NODE_ENV !== "production") {
    allowedOrigins.add(developmentFrontendOrigin);
  }

  return [...allowedOrigins];
};

const allowedOrigins = buildAllowedOrigins();

const corsOptions: cors.CorsOptions = {
  // Static allowlist (not an origin callback): cors then answers every OPTIONS
  // preflight itself with 204, omitting Access-Control-Allow-Origin for
  // unlisted origins so the browser rejects them, instead of letting the
  // preflight fall through to the route handlers below. Requests with no
  // Origin header (curl, server-to-server) get no CORS headers and continue
  // to the existing route guards unchanged.
  origin: allowedOrigins,
  credentials: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Authorization", "Content-Type"],
};

// CORS runs before Better Auth and every API route so preflight OPTIONS
// requests are answered here and never reach the route handlers.
app.use(cors(corsOptions));

const handleAuthRequest = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await toNodeHandler(getAuth())(req, res);
  } catch (error) {
    next(error);
  }
};

app.post(
  "/api/auth/sign-up/email",
  express.json(),
  express.urlencoded({ extended: false }),
  validateRequest(customerRegistrationSchema),
  handleAuthRequest
);

app.all("/api/auth/*splat", handleAuthRequest);

app.use("/api/payments", paymentRouter);

app.use(express.json());
app.use("/api/notifications", notificationRouter);
app.use("/api/uploads", imageUploadRouter);
app.use("/api/recycling-assistant", recyclingAssistantRouter);
app.use("/api/dashboard", dashboardRouter);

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

// Customer pickup request routes
app.use("/api/collection-requests", collectionRequestRouter);

// Operator routes
app.use("/api/operators", operatorRouter);

export default app;
