import express, { Application } from "express";
import cors from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import router from "../routes/index";
import { errorMiddleware } from "../middlewares/error.middleware";
import { swaggerSpec } from "../docs/index";
import { env } from "./env";

export function createApp(): Application {
  const app = express();

  // Configure Express `trust proxy` strictly by exact hop count (via TRUST_PROXY env var;
  // disabled by default in local dev, set to 1 behind a single reverse proxy like Render/Nginx).
  if (env.TRUST_PROXY !== false) {
    app.set("trust proxy", env.TRUST_PROXY);
  }
  app.disable("x-powered-by");
  app.use(helmet());
  const allowAllOrigins = env.CORS_ORIGINS.includes("*");
  app.use(
    cors({
      origin: allowAllOrigins ? true : env.CORS_ORIGINS,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );
  app.use(express.json({ limit: "256kb" }));
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== "production") {
    app.use(
      "/docs",
      swaggerUi.serve,
      swaggerUi.setup(swaggerSpec, {
        customSiteTitle: "Classment API Docs",
        swaggerOptions: { persistAuthorization: true },
      }),
    );
  }

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  app.use("/api/v1", router);

  app.use(errorMiddleware);

  return app;
}
