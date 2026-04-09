import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import router from "./routes/index.js";

export const app = express();

app.use(helmet());
app.use(cors());
app.use(morgan("dev"));
app.use((req, _res, next) => {
  if (req.path.startsWith("/webhooks/razorpay")) return next();
  express.json()(req, _res, next);
});

app.use(router);

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof Error) {
    return res.status((error as any).statusCode ?? 400).json({ message: error.message });
  }
  return res.status(500).json({ message: "Internal server error" });
});
