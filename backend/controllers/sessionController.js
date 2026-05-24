// backend/controllers/sessionController.js
import asyncHandler from "express-async-handler";
import Session from "../models/SessionModel.js";
import fetch from "node-fetch";
import fs from "fs";
import path from "path";

const AI_URL = "http://127.0.0.1:8000";

// ── Fetch with timeout ─────────────────────────────────────────────────────
const fetchWithTimeout = async (url, options, ms = 20000) => {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
};

// ── Transcribe audio ───────────────────────────────────────────────────────
// ✅ Sends the saved file PATH as JSON to Python.
// Python opens the file directly and sends it to Groq STT API.
// This avoids all Node.js Blob/FormData binary transfer issues.
const transcribeAudio = async (filePath) => {
  try {
    if (!fs.existsSync(filePath)) {
      console.error(`❌ Audio file not found: ${filePath}`);
      return "";
    }

    const fileSize = fs.statSync(filePath).size;
    console.log(`🎙️  Audio file ready: ${filePath} (${fileSize} bytes)`);

    if (fileSize === 0) {
      console.error("❌ Audio file is 0 bytes — nothing to transcribe");
      return "";
    }

    // Send absolute path as JSON — Python reads it directly
    const absolutePath = path.resolve(filePath);
    const res = await fetchWithTimeout(
      `${AI_URL}/transcribe-path`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file_path: absolutePath }),
      },
      30000,
    );

    if (!res.ok) {
      console.error(`❌ Transcription service returned ${res.status}`);
      return "";
    }

    const data = await res.json();
    const text = (data.text || "").trim();

    if (text) {
      console.log(
        `✅ Transcription (${text.length} chars): "${text.slice(0, 100)}"`,
      );
    } else {
      console.warn("⚠️  Transcription returned empty string");
    }

    return text;
  } catch (err) {
    console.error("❌ transcribeAudio error:", err.message);
    return "";
  }
};

// ================= CREATE SESSION =================
export const createSession = asyncHandler(async (req, res) => {
  try {
    const { role, level, interviewType, count } = req.body;
    if (!role || !level || !interviewType || !count) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    const session = await Session.create({
      user: req.user._id,
      role,
      level,
      interviewType,
      status: "in-progress",
      questions: [],
    });

    try {
      const aiRes = await fetchWithTimeout(
        `${AI_URL}/generate-questions`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            role,
            level,
            interview_type: interviewType,
            count,
          }),
        },
        30000,
      );
      if (aiRes.ok) {
        const data = await aiRes.json();
        if (data.questions?.length) {
          session.questions = data.questions.map((q, i) => ({
            questionText: q,
            questionType:
              interviewType === "coding-mix"
                ? i % 2 === 0
                  ? "oral"
                  : "coding"
                : "oral",
            isSubmitted: false,
            isEvaluated: false,
          }));
          await session.save();
        }
      }
    } catch (e) {
      console.error("AI generation error:", e.message);
    }

    return res.status(201).json(session);
  } catch (error) {
    console.error("CREATE SESSION ERROR:", error.message);
    return res.status(500).json({ message: error.message });
  }
});

// ================= GET ALL SESSIONS =================
export const getSessions = asyncHandler(async (req, res) => {
  try {
    const sessions = await Session.find({ user: req.user._id }).sort({
      createdAt: -1,
    });
    res.json(sessions);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// ================= GET SESSION BY ID =================
export const getSessionById = asyncHandler(async (req, res) => {
  try {
    const session = await Session.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!session) return res.status(404).json({ message: "Session not found" });
    res.json(session);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// ================= DELETE SESSION =================
export const deleteSession = asyncHandler(async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ message: "Session not found" });
    if (session.user.toString() !== req.user._id.toString()) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    await session.deleteOne();
    res.json({ id: req.params.id, message: "Session deleted" });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// ================= SUBMIT ANSWER =================
export const submitAnswer = asyncHandler(async (req, res) => {
  try {
    const session = await Session.findById(req.params.id);
    if (!session) return res.status(404).json({ message: "Session not found" });

    const index = Number(req.body.questionIndex);
    if (isNaN(index) || index < 0 || !session.questions[index]) {
      return res.status(400).json({ message: "Invalid question index" });
    }

    const question = session.questions[index];
    if (!question.questionType) question.questionType = "oral";

    // ── Debug log — check if multer received the file ──────────────────
    console.log("─── submitAnswer ───────────────────────────────");
    console.log("  questionIndex :", req.body.questionIndex);
    console.log(
      "  code present  :",
      !!(req.body.code && req.body.code !== "undefined"),
    );
    console.log(
      "  multer file   :",
      req.file
        ? `✅ ${req.file.originalname} → ${req.file.path} (${req.file.size}b)`
        : "❌ NO FILE — multer got nothing",
    );
    console.log("────────────────────────────────────────────────");

    // Save code
    if (req.body.code && req.body.code !== "undefined") {
      question.userSubmittedCode = req.body.code;
    }

    // Save audio path
    if (req.file) question.audioPath = req.file.path;

    question.isSubmitted = true;
    await session.save({ validateBeforeSave: false });

    // ── Step 1: Transcribe ─────────────────────────────────────────────
    let transcribedText = "";

    if (req.file?.path) {
      transcribedText = await transcribeAudio(req.file.path);
      if (transcribedText) {
        question.userAnswerText = transcribedText;
      }
    }

    // ── Step 2: Evaluate ───────────────────────────────────────────────
    try {
      const evalRes = await fetchWithTimeout(
        `${AI_URL}/evaluate-answer`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: question.questionText,
            question_type: question.questionType,
            role: session.role,
            level: session.level,
            user_answer: transcribedText,
            user_code: req.body.code || "",
          }),
        },
        20000,
      );

      if (evalRes.ok) {
        const d = await evalRes.json();
        question.technicalScore = d.technicalScore ?? 0;
        question.confidenceScore = d.confidenceScore ?? 0;
        question.aiFeedback = d.aiFeedback ?? "";
        question.idealAnswer = d.idealAnswer ?? "";
        question.isEvaluated = true;
        await session.save({ validateBeforeSave: false });
        console.log(
          `✅ Scores: tech=${d.technicalScore} conf=${d.confidenceScore}`,
        );
      }
    } catch (evalErr) {
      console.error("⚠️  Evaluation error (non-fatal):", evalErr.message);
    }

    res.json(session);
  } catch (error) {
    console.error("❌ SUBMIT ANSWER ERROR:", error.message);
    res.status(500).json({ message: error.message });
  }
});

// ================= END SESSION =================
export const endSession = asyncHandler(async (req, res) => {
  try {
    const session = await Session.findOne({
      _id: req.params.id,
      user: req.user._id,
    });
    if (!session) return res.status(404).json({ message: "Session not found" });
    if (session.status === "completed") return res.json(session);

    const evaluated = session.questions.filter((q) => q.isEvaluated);
    const avg = (field) =>
      evaluated.length > 0
        ? Math.round(
            evaluated.reduce((s, q) => s + (q[field] || 0), 0) /
              evaluated.length,
          )
        : 0;

    session.status = "completed";
    session.endTime = new Date();
    session.metrics = {
      avgTechnical: avg("technicalScore"),
      avgConfidence: avg("confidenceScore"),
    };
    session.overallScore = Math.round(
      (avg("technicalScore") + avg("confidenceScore")) / 2,
    );

    await session.save({ validateBeforeSave: false });
    res.json(session);
  } catch (error) {
    console.error("END SESSION ERROR:", error.message);
    res.status(500).json({ message: error.message });
  }
});
