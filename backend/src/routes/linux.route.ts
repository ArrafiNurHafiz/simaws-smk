import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth.middleware.js";
import {
  createSession,
  listSessions,
  getSession,
  stopSession,
  executeCommand,
  resetSessionFiles,
  getContainerStats,
} from "../controllers/linux.controller.js";

const router = Router();

router.use(authenticate);
router.use(requireRole("SISWA", "GURU"));

router.post("/", createSession);
router.get("/", listSessions);
router.get("/:id", getSession);
router.delete("/:id", stopSession);
router.post("/:id/exec", executeCommand);
router.post("/:id/reset", resetSessionFiles);
router.get("/:id/stats", getContainerStats);

export default router;
