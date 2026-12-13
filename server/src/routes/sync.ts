import { Router } from "express";
import { enqueueDailySummary, runCycle, syncStatus } from "../services/syncService";

const r = Router();

r.get("/status", (_req, res) => {
  res.json(syncStatus());
});

r.post("/now", async (_req, res, next) => {
  try {
    enqueueDailySummary(true);
    await runCycle(true);
    res.json(syncStatus());
  } catch (err) {
    next(err);
  }
});

export default r;
