import path from "path";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import swaggerJsdoc from "swagger-jsdoc";
import swaggerUi from "swagger-ui-express";
import { config } from "./config.js";
import { errorHandler } from "./middleware/error.middleware.js";
import routes from "./routes/index.js";
import { logger } from "./utils/logger.js";

const app = express();

app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
}));

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || origin.startsWith("http://localhost") || config.frontendUrls.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Authorization", "Content-Type", "Accept"],
}));

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan("combined", {
  stream: { write: (message: string) => logger.info(message.trim()) },
}));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Terlalu banyak permintaan, silakan coba lagi nanti",
  },
});
app.use("/api/", limiter);

const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: "3.0.0",
    info: {
      title: "SIMAWS-SMK API",
      version: "1.0.0",
      description: "API untuk AWS Simulator SMK",
    },
    servers: [{ url: "/api" }],
  },
  apis: ["./src/routes/*.ts", "./src/controllers/*.ts", path.join(__dirname, "./routes/*.js"), path.join(__dirname, "./controllers/*.js")],
});
app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    message: "SIMAWS-SMK API is running",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api", routes);

app.use(errorHandler);

export default app;
