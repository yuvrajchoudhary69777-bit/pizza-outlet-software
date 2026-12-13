import { Router } from "express";
import { acceptOrder, cancelOrder, completeOrder, createOrder, getOrder, listOrders, websiteQueue } from "../services/orderService";

const r = Router();

r.get("/", (req, res) => {
  const { status, source, date } = req.query as Record<string, string | undefined>;
  res.json(listOrders({ status, source, date }));
});

r.get("/queue/website", (_req, res) => {
  res.json(websiteQueue());
});

r.post("/", (req, res, next) => {
  try {
    res.status(201).json(createOrder(req.body, { actor: req.staff, approvalPin: String(req.headers["x-approval-pin"] || "") || undefined }));
  } catch (err) {
    next(err);
  }
});

r.get("/:id", (req, res) => {
  const order = getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: "Order not found" });
  res.json(order);
});

r.post("/:id/accept", (req, res, next) => {
  try {
    res.json(acceptOrder(req.params.id));
  } catch (err) {
    next(err);
  }
});

r.post("/:id/complete", (req, res, next) => {
  try {
    res.json(completeOrder(req.params.id));
  } catch (err) {
    next(err);
  }
});

r.post("/:id/cancel", (req, res, next) => {
  try {
    res.json(cancelOrder(req.params.id, { actor: req.staff, approvalPin: String(req.headers["x-approval-pin"] || "") || undefined }));
  } catch (err) {
    next(err);
  }
});

export default r;
