import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../lib/http.js";
import { ZodError } from "zod";

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ ok: false, error: { message: "Not found" } });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      ok: false,
      error: {
        message: "Validation error",
        details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
    });
  }

  if (err instanceof ApiError) {
    return res.status(err.status).json({
      ok: false,
      error: { message: err.message, details: err.details },
    });
  }

  console.error("[error]", err);
  const message = err instanceof Error ? err.message : "Internal server error";
  return res.status(500).json({ ok: false, error: { message } });
}
