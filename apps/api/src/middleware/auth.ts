import createHttpError from "http-errors";
import type { NextFunction, Request, Response } from "express";
import { supabaseAnon } from "../lib/supabase.js";

export type AppRole = "user" | "admin";

export interface AuthContext {
  userId: string;
  role: AppRole;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.headers.authorization?.replace("Bearer ", "").trim();
  if (!token) {
    return next(createHttpError(401, "Missing authorization token"));
  }

  const { data, error } = await supabaseAnon.auth.getUser(token);
  if (error || !data.user) {
    return next(createHttpError(401, "Invalid session"));
  }

  const roleClaim = (data.user.user_metadata?.role as AppRole | undefined) ?? "user";
  req.auth = { userId: data.user.id, role: roleClaim };
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.role !== "admin") {
    return next(createHttpError(403, "Admin role required"));
  }

  next();
}
