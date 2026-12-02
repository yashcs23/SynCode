import { Router, type Request, type Response } from "express";
import {
  SupportedLanguage,
  STARTER_CODE,
} from "./types.js";
import { executeCode, testRunnerConnection } from "./judge0.js";
import {
  listActiveRooms,
  getOrCreateRoomState,
  getRecentActivity,
  recordActivity,
} from "./socketHandler.js";

const router = Router();

router.get("/rooms", (_req: Request, res: Response) => {
  res.json({ rooms: listActiveRooms() });
});

router.post("/rooms", async (req: Request, res: Response) => {
  try {
    const { title, language, ownerName, roomId: requestedId } = req.body ?? {};
    const validLanguages: SupportedLanguage[] = ["javascript", "python", "cpp", "java"];
    const lang: SupportedLanguage = validLanguages.includes(language)
      ? language
      : "javascript";

    const cleanSlug =
      typeof requestedId === "string" && requestedId.trim()
        ? requestedId
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9-_]/g, "-")
            .slice(0, 32)
        : `sc-${Math.random().toString(36).slice(2, 8)}`;

    const room = getOrCreateRoomState(cleanSlug, lang, title, ownerName);
    recordActivity(room.roomId, room.ownerName, `Created room "${room.title}"`);

    res.status(201).json({
      room: {
        roomId: room.roomId,
        title: room.title,
        ownerName: room.ownerName,
        language: room.language,
        participantCount: room.participants.length,
        createdAt: room.createdAt,
        lastActiveAt: room.lastActiveAt,
      },
    });
  } catch {
    res.status(500).json({ error: { code: "ROOM_CREATE_ERROR", message: "Failed to create room." } });
  }
});

router.get("/room/:roomId", (req: Request, res: Response) => {
  try {
    const roomIdParam = req.params.roomId;
    const roomId = (Array.isArray(roomIdParam) ? roomIdParam[0] : roomIdParam).trim().toLowerCase();
    const room = getOrCreateRoomState(roomId);
    res.json({
      roomId: room.roomId,
      title: room.title,
      language: room.language,
      participantCount: room.participants.length,
      createdAt: room.createdAt,
    });
  } catch {
    res.status(500).json({ error: { code: "ROOM_ERROR", message: "Failed to load room." } });
  }
});

router.get("/activity", (_req: Request, res: Response) => {
  try {
    res.json({ activity: getRecentActivity() });
  } catch {
    res.status(500).json({ error: { code: "ACTIVITY_ERROR", message: "Failed to load activity." } });
  }
});

router.post("/test-runner", async (req: Request, res: Response) => {
  try {
    const { url, apiKey } = req.body;
    if (!url || typeof url !== "string") {
      return res.status(400).json({ ok: false, message: "URL is required." });
    }
    const testResult = await testRunnerConnection(url, apiKey);
    res.json(testResult);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    res.status(500).json({ ok: false, message: `Test failed: ${msg}` });
  }
});

router.post("/run", async (req: Request, res: Response) => {
  try {
    const { sourceCode, language, stdin, customRunnerUrl, customApiKey } = req.body;

    if (!sourceCode) {
      return res.status(400).json({
        success: false,
        status: { id: 0, description: "Missing Code" },
        error: "Missing required field: sourceCode.",
      });
    }

    const validLanguages: SupportedLanguage[] = ["javascript", "python", "cpp", "java"];
    const lang = validLanguages.includes(language) ? language : "javascript";

    const result = await executeCode(sourceCode, lang, stdin, customRunnerUrl, customApiKey);
    res.json(result);
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    res.status(500).json({
      success: false,
      status: { id: -1, description: "Internal Server Error" },
      error: `Server failed to process execution request: ${errorMsg}`,
    });
  }
});

router.get("/starter/:language", (req: Request, res: Response) => {
  const lang = req.params.language as SupportedLanguage;
  const code = STARTER_CODE[lang] || STARTER_CODE.javascript;
  res.json({ language: lang, starterCode: code });
});

export default router;