// frontend/src/pages/InterviewRunner.jsx
import React, { useEffect, useState, useRef } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useParams, useNavigate } from "react-router-dom";
import {
  getSessionById,
  submitAnswer,
  endSession,
} from "../features/sessions/sessionSlice";
import MonacoEditor from "@monaco-editor/react";
import { toast } from "react-toastify";

const SUPPORTED_LANGUAGES = [
  { label: "JavaScript", value: "javascript" },
  { label: "TypeScript", value: "typescript" },
  { label: "Python", value: "python" },
  { label: "Java", value: "java" },
  { label: "C++", value: "cpp" },
  { label: "C#", value: "csharp" },
  { label: "Go", value: "go" },
  { label: "Swift", value: "swift" },
  { label: "Kotlin", value: "kotlin" },
  { label: "SQL", value: "sql" },
  { label: "HTML", value: "html" },
  { label: "CSS", value: "css" },
  { label: "Solidity", value: "solidity" },
  { label: "Shell", value: "shell" },
  { label: "Plain Text", value: "plaintext" },
];

const ROLE_LANGUAGE_MAP = {
  "MERN Stack Developer": "javascript",
  "MEAN Stack Developer": "typescript",
  "Full Stack Python": "python",
  "Full Stack Java": "java",
  "Frontend Developer": "javascript",
  "Backend Developer": "javascript",
  "Data Scientist": "python",
  "Data Analyst": "python",
  "Machine Learning Engineer": "python",
  "DevOps Engineer": "shell",
  "Cloud Engineer (AWS/Azure/GCP)": "plaintext",
  "Cybersecurity Engineer": "python",
  "Blockchain Developer": "solidity",
  "Mobile Developer (iOS/Android)": "swift",
  "Game Developer": "csharp",
  "QA Automation Engineer": "python",
  "UI/UX Designer": "css",
  "Product Manager": "plaintext",
};

const formatTime = (secs) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
};

const getScoreColor = (s) =>
  s >= 70 ? "text-emerald-600" : s >= 40 ? "text-amber-500" : "text-red-500";
const getBarColor = (s) =>
  s >= 70 ? "bg-emerald-400" : s >= 40 ? "bg-amber-400" : "bg-red-400";

// ── Feedback card ─────────────────────────────────────────────────────────────
const FeedbackCard = ({ question }) => (
  <div className="bg-gradient-to-br from-teal-50 to-slate-50 border border-teal-100 rounded-2xl p-5 sm:p-6 space-y-5">
    <div className="flex items-center gap-2">
      <span className="w-2 h-6 bg-teal-500 rounded-full" />
      <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider">
        AI Feedback
      </h3>
      <span className="ml-auto text-[10px] font-bold text-teal-600 bg-teal-100 px-2 py-1 rounded-full">
        Instant
      </span>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {[
        { label: "Technical Score", score: question.technicalScore },
        { label: "Confidence Score", score: question.confidenceScore },
      ].map(({ label, score }) => (
        <div key={label} className="space-y-1">
          <div className="flex justify-between">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
              {label}
            </span>
            <span className={`text-sm font-black ${getScoreColor(score)}`}>
              {score}%
            </span>
          </div>
          <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${getBarColor(score)}`}
              style={{ width: `${score}%` }}
            />
          </div>
        </div>
      ))}
    </div>

    <div className="space-y-1.5">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
        Feedback
      </p>
      <p className="text-sm text-slate-700 leading-relaxed bg-white rounded-xl p-3 border border-slate-100">
        {question.aiFeedback}
      </p>
    </div>

    <div className="space-y-1.5">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
        Ideal Answer
      </p>
      <pre className="text-xs bg-slate-900 text-slate-300 p-4 rounded-xl whitespace-pre-wrap font-mono leading-relaxed overflow-x-auto">
        {question.idealAnswer}
      </pre>
    </div>
  </div>
);

const EvaluatingCard = () => (
  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 flex items-center gap-4">
    <div className="w-10 h-10 rounded-full bg-teal-100 flex items-center justify-center shrink-0">
      <div className="w-5 h-5 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
    </div>
    <div>
      <p className="text-sm font-bold text-slate-700">
        Transcribing & Evaluating...
      </p>
      <p className="text-xs text-slate-400 mt-0.5">
        Whisper is reading your audio, then AI is scoring your answer.
      </p>
    </div>
  </div>
);

// ── Main component ────────────────────────────────────────────────────────────
function InterviewRunner() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const { activeSession } = useSelector((s) => s.sessions);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedLanguage, setSelectedLanguage] = useState("javascript");
  const [submittedLocal, setSubmittedLocal] = useState({});
  const [drafts, setDrafts] = useState({});
  // audioBlobs state — drives UI (hasAudio badge, button enable)
  const [audioBlobs, setAudioBlobs] = useState({});
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEnding, setIsEnding] = useState(false);

  // ── Refs ────────────────────────────────────────────────────────────────────
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const loadedRef = useRef(false);
  const feedbackRef = useRef(null);

  // ✅ KEY FIX: store blobs in a ref so handleSubmitAnswer always reads fresh value
  //    (React state closures are stale inside async functions)
  const audioBlobsRef = useRef({});

  // ✅ KEY FIX: track current question index in a ref for use inside callbacks
  const currentIndexRef = useRef(0);
  useEffect(() => {
    currentIndexRef.current = currentQuestionIndex;
  }, [currentQuestionIndex]);

  // Load session once
  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    dispatch(getSessionById(sessionId));
  }, [dispatch, sessionId]);

  // Default language
  useEffect(() => {
    if (activeSession?.role)
      setSelectedLanguage(
        ROLE_LANGUAGE_MAP[activeSession.role] || "javascript",
      );
  }, [activeSession?.role]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      clearInterval(timerRef.current);
    };
  }, []);

  // Scroll to feedback when it appears
  useEffect(() => {
    const q = activeSession?.questions?.[currentQuestionIndex];
    if (q?.isEvaluated && feedbackRef.current) {
      setTimeout(
        () =>
          feedbackRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          }),
        200,
      );
    }
  }, [activeSession?.questions?.[currentQuestionIndex]?.isEvaluated]);

  // Derived
  const totalQuestions = activeSession?.questions?.length ?? 0;
  const currentQuestion = activeSession?.questions?.[currentQuestionIndex];
  const isReduxSubmitted = currentQuestion?.isSubmitted === true;
  const isLocallySubmitted = submittedLocal[currentQuestionIndex] === true;
  const isQuestionLocked = isReduxSubmitted || isLocallySubmitted;
  const hasAudio = !!audioBlobs[currentQuestionIndex]; // drives UI only
  const currentDraft = drafts[currentQuestionIndex] || {};
  const showEvaluating = isQuestionLocked && !currentQuestion?.isEvaluated;
  const showFeedback = isQuestionLocked && currentQuestion?.isEvaluated;

  // ── Recording ──────────────────────────────────────────────────────────────
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];

      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mr.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const idx = currentIndexRef.current; // ✅ always current index

        audioBlobsRef.current[idx] = blob; // ✅ store in ref immediately (sync)
        setAudioBlobs((prev) => ({ ...prev, [idx]: blob })); // also update state for UI

        stream.getTracks().forEach((t) => t.stop());
      };

      mr.start();
      setIsRecording(true);
      setRecordingTime(0);
      timerRef.current = setInterval(
        () => setRecordingTime((t) => t + 1),
        1000,
      );
    } catch {
      toast.error("Microphone access denied. Please allow mic permissions.");
    }
  };

  // ── Promise-based stop: resolves with the blob once onstop fires ─────────
  // ✅ KEY FIX: old code used setTimeout(400ms) but state was still stale.
  //    This waits for the actual MediaRecorder.onstop event before resolving.
  const stopRecordingAndWait = () => {
    return new Promise((resolve) => {
      const mr = mediaRecorderRef.current;

      // Already stopped — return blob from ref (never stale)
      if (!mr || mr.state !== "recording") {
        resolve(audioBlobsRef.current[currentIndexRef.current] || null);
        return;
      }

      // Override onstop to also resolve the promise
      mr.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const idx = currentIndexRef.current;

        audioBlobsRef.current[idx] = blob; // ✅ ref (sync, never stale)
        setAudioBlobs((prev) => ({ ...prev, [idx]: blob })); // state (async, UI only)

        streamRef.current?.getTracks().forEach((t) => t.stop());
        resolve(blob); // ✅ promise resolves with real blob
      };

      mr.stop();
      setIsRecording(false);
      clearInterval(timerRef.current);
    });
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    clearInterval(timerRef.current);
  };

  const toggleRecording = () => {
    if (isQuestionLocked) return;
    isRecording ? stopRecording() : startRecording();
  };

  // ── Navigation ─────────────────────────────────────────────────────────────
  const handleNavigation = (index) => {
    if (index < 0 || index >= totalQuestions) return;
    if (isRecording) stopRecording();
    setCurrentQuestionIndex(index);
    setRecordingTime(0);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // ── Submit ──────────────────────────────────────────────────────────────────
  const handleSubmitAnswer = async () => {
    if (isQuestionLocked || isSubmitting) return;

    let audioBlob;

    if (isRecording) {
      // ✅ Stop and wait for real blob — no stale state, no setTimeout
      toast.info("Stopping recording...");
      audioBlob = await stopRecordingAndWait();
    } else {
      // ✅ Read from ref, never from stale closure
      audioBlob = audioBlobsRef.current[currentQuestionIndex];
    }

    // Guard: need audio or code
    if (!audioBlob && !currentDraft.code) {
      toast.error("Please record your answer or write code before submitting.");
      return;
    }

    setIsSubmitting(true);
    setSubmittedLocal((prev) => ({ ...prev, [currentQuestionIndex]: true }));

    const formData = new FormData();
    formData.append("questionIndex", currentQuestionIndex);

    if (currentDraft.code) formData.append("code", currentDraft.code);

    if (audioBlob) {
      // ✅ Field name MUST match uploadMiddleware.js → upload.single("audioFile")
      formData.append(
        "audioFile",
        audioBlob,
        `answer_q${currentQuestionIndex}.webm`,
      );
      console.log(`🎙️ Submitting audio blob — size: ${audioBlob.size} bytes`);
    } else {
      console.log("⚠️ No audio blob — submitting code only");
    }

    try {
      await dispatch(submitAnswer({ sessionId, formData })).unwrap();
      toast.success(
        `Q${currentQuestionIndex + 1} submitted! AI is evaluating...`,
      );
    } catch {
      setSubmittedLocal((prev) => ({ ...prev, [currentQuestionIndex]: false }));
      toast.error("Submission failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Finish ──────────────────────────────────────────────────────────────────
  const handleFinishInterview = async () => {
    if (isEnding) return;
    if (!window.confirm("Finish the interview? You cannot go back.")) return;
    if (isRecording) stopRecording();
    setIsEnding(true);
    try {
      await dispatch(endSession(sessionId)).unwrap();
      navigate(`/review/${sessionId}`);
    } catch {
      toast.error("Failed to end session.");
      setIsEnding(false);
    }
  };

  if (!activeSession) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="animate-spin h-12 w-12 border-t-2 border-b-2 border-teal-500 rounded-full" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 pb-20 space-y-5">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-slate-900 uppercase tracking-tight">
            {activeSession.role}
          </h1>
          <div className="flex items-center gap-1.5 mt-2">
            {activeSession.questions.map((q, i) => (
              <button
                key={i}
                onClick={() => handleNavigation(i)}
                title={`Q${i + 1}`}
                className={`h-2.5 rounded-full transition-all duration-300 ${
                  i === currentQuestionIndex
                    ? "w-6 bg-teal-500"
                    : q.isSubmitted || submittedLocal[i]
                      ? "w-2.5 bg-teal-300"
                      : "w-2.5 bg-slate-300 hover:bg-slate-400"
                }`}
              />
            ))}
          </div>
        </div>
        <button
          onClick={handleFinishInterview}
          disabled={isEnding}
          className="bg-red-500 hover:bg-red-600 disabled:bg-red-300 text-white font-black text-[11px] uppercase tracking-widest px-4 py-2.5 rounded-xl transition-all"
        >
          {isEnding ? "Finishing..." : "Finish Interview"}
        </button>
      </div>

      {/* Question card */}
      <div className="bg-slate-900 rounded-2xl sm:rounded-3xl p-6 sm:p-8">
        <div className="flex items-center justify-between mb-3">
          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
            Question {currentQuestionIndex + 1} / {totalQuestions}
          </span>
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded-lg ${
                currentQuestion?.questionType === "coding"
                  ? "bg-blue-900/60 text-blue-300"
                  : "bg-teal-900/60 text-teal-300"
              }`}
            >
              {currentQuestion?.questionType === "coding"
                ? "💻 Coding"
                : "🎤 Oral"}
            </span>
            {showFeedback && (
              <span className="text-[10px] font-black text-teal-400 uppercase tracking-wider">
                ✓ Feedback Ready
              </span>
            )}
          </div>
        </div>
        <p className="text-white text-base sm:text-xl font-semibold leading-relaxed">
          {currentQuestionIndex + 1}. {currentQuestion?.questionText}
        </p>
      </div>

      {/* Prev / Next */}
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => handleNavigation(currentQuestionIndex - 1)}
          disabled={currentQuestionIndex === 0}
          className="py-3 rounded-xl border-2 border-slate-200 text-slate-600 font-bold text-sm hover:border-teal-300 hover:text-teal-600 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          ← Prev
        </button>
        <button
          onClick={() => handleNavigation(currentQuestionIndex + 1)}
          disabled={currentQuestionIndex === totalQuestions - 1}
          className="py-3 rounded-xl border-2 border-slate-200 text-slate-600 font-bold text-sm hover:border-teal-300 hover:text-teal-600 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
        >
          Next →
        </button>
      </div>

      {/* Answer panels — hidden after submission */}
      {!isQuestionLocked && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
          {/* Voice Answer */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">
              Voice Answer
            </p>
            <p className="text-xs text-slate-400 mb-4">
              Record your answer. Whisper will transcribe it automatically.
            </p>

            <div className="flex flex-col items-center gap-4">
              {/* Audio ready badge */}
              {hasAudio && !isRecording && (
                <div className="flex items-center gap-2 bg-teal-50 border border-teal-200 px-4 py-2 rounded-full">
                  <span className="w-2 h-2 rounded-full bg-teal-500" />
                  <span className="text-xs font-bold text-teal-700">
                    Audio recorded — ready to submit
                  </span>
                </div>
              )}

              {/* Waveform when recording */}
              {isRecording && (
                <div className="flex items-end gap-1 h-8">
                  {[...Array(7)].map((_, i) => (
                    <div
                      key={i}
                      className="w-1.5 bg-red-400 rounded-full animate-bounce"
                      style={{
                        height: `${30 + (i % 3) * 20}%`,
                        animationDelay: `${i * 0.1}s`,
                        minHeight: "6px",
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Record button */}
              <button
                onClick={toggleRecording}
                className={`w-20 h-20 rounded-full flex items-center justify-center shadow-lg transition-all ${
                  isRecording
                    ? "bg-red-500 hover:bg-red-600 scale-110 ring-4 ring-red-200"
                    : "bg-teal-500 hover:bg-teal-600 hover:scale-105"
                }`}
              >
                {isRecording ? (
                  <span className="w-7 h-7 bg-white rounded-sm" />
                ) : (
                  <svg
                    className="w-9 h-9 text-white"
                    fill="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z" />
                    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
                  </svg>
                )}
              </button>

              <p
                className={`text-xs font-semibold text-center ${isRecording ? "text-red-500" : "text-slate-400"}`}
              >
                {isRecording
                  ? `🔴 Recording ${formatTime(recordingTime)} — tap stop when done`
                  : hasAudio
                    ? "Tap mic to re-record"
                    : "Tap mic to start recording"}
              </p>
            </div>
          </div>

          {/* Code editor */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Code Implementation
              </p>
              <select
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <MonacoEditor
              height="280px"
              language={selectedLanguage}
              theme="vs-dark"
              value={currentDraft.code || ""}
              onChange={(val) =>
                setDrafts((prev) => ({
                  ...prev,
                  [currentQuestionIndex]: {
                    ...prev[currentQuestionIndex],
                    code: val,
                  },
                }))
              }
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                scrollBeyondLastLine: false,
                wordWrap: "on",
              }}
            />
          </div>
        </div>
      )}

      {/* Submit button */}
      {!isQuestionLocked && (
        <button
          onClick={handleSubmitAnswer}
          disabled={isSubmitting || (!hasAudio && !currentDraft.code)}
          className={`w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest transition-all ${
            isSubmitting
              ? "bg-teal-300 text-white cursor-wait"
              : !hasAudio && !currentDraft.code
                ? "bg-slate-200 text-slate-400 cursor-not-allowed"
                : "bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white shadow-lg shadow-teal-100"
          }`}
        >
          {isSubmitting
            ? "Submitting & Transcribing..."
            : !hasAudio && !currentDraft.code
              ? "Record audio or write code first"
              : "Submit Answer"}
        </button>
      )}

      {/* Evaluating spinner */}
      {showEvaluating && <EvaluatingCard />}

      {/* Feedback + navigation after submission */}
      {showFeedback && (
        <div ref={feedbackRef} className="space-y-4">
          <FeedbackCard question={currentQuestion} />

          {currentQuestionIndex < totalQuestions - 1 ? (
            <button
              onClick={() => handleNavigation(currentQuestionIndex + 1)}
              className="w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest bg-slate-900 hover:bg-slate-700 text-white transition-all"
            >
              Next Question →
            </button>
          ) : (
            <button
              onClick={handleFinishInterview}
              disabled={isEnding}
              className="w-full py-4 rounded-2xl font-black text-sm uppercase tracking-widest bg-red-500 hover:bg-red-600 text-white transition-all"
            >
              {isEnding
                ? "Finishing..."
                : "🏁 Finish Interview & See Full Review"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default InterviewRunner;
