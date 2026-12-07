import dotenv from "dotenv";

dotenv.config();

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",

  DB_HOST: process.env.DB_HOST || "",
  DB_PORT: Number(process.env.DB_PORT) || 3306,
  DB_USER: process.env.DB_USER || "",
  DB_PASSWORD: process.env.DB_PASSWORD || "",
  DB_NAME: process.env.DB_NAME || "cosplayverse",
  DB_SSL: process.env.DB_SSL === "true",
  DB_CA_PATH: process.env.DB_CA_PATH || "certs/ca.pem",

  JWT_SECRET: process.env.JWT_SECRET || "",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "1d",

  MAX_FILE_SIZE: Number(process.env.MAX_FILE_SIZE) || 5242880,
  UPLOAD_DIR: process.env.UPLOAD_DIR || "uploads/products",
};
