import dotenv from "dotenv";
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || "3000", 10),
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrls: (process.env.FRONTEND_URL || "http://localhost:3001").split(",").map(s => s.trim()).filter(Boolean),

  db: {
    url: process.env.DATABASE_URL || "postgresql://simaws:simaws123@localhost:5432/simaws_db",
  },

  redis: {
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379", 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },

  jwt: {
    secret: process.env.JWT_SECRET || "dev-jwt-secret-change-in-production",
    refreshSecret: process.env.JWT_REFRESH_SECRET || "dev-jwt-refresh-secret-change-in-production",
    expiresIn: process.env.JWT_EXPIRES_IN || "1h",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  },

  minio: {
    endpoint: process.env.MINIO_ENDPOINT || "localhost:9000",
    accessKey: process.env.MINIO_ROOT_USER || "minioadmin",
    secretKey: process.env.MINIO_ROOT_PASSWORD || "minioadmin123",
    bucket: process.env.MINIO_BUCKET || "simaws-assets",
    useSSL: process.env.MINIO_USE_SSL === "true",
  },

  localstack: {
    endpoint: process.env.LOCALSTACK_ENDPOINT || "http://localhost:4566",
    region: process.env.AWS_REGION || "ap-southeast-1",
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || "test",
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test",
  },

  docker: {
    host: process.env.DOCKER_HOST || "unix:///var/run/docker.sock",
  },
} as const;

export type Config = typeof config;
