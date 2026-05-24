// frontend/src/pages/SessionReview.jsx
import { useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useParams, Link } from "react-router-dom";
import { getSessionById } from "../features/sessions/sessionSlice";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from "chart.js";
import { Bar } from "react-chartjs-2";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

// ── Helpers ────────────────────────────────────────────────────────────────
const formatDuration = (start, end) => {
  if (!start || !end) return "N/A";
  const diff = new Date(end) - new Date(start);
  const minutes = Math.floor(diff / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
};

const sanitizeText = (text) => text?.replace(/^\d+[\s.)]+/, "").trim() ?? "";

const getScoreColor = (score) => {
  if (score >= 70) return "text-emerald-600";
  if (score >= 40) return "text-amber-500";
  return "text-red-500";
};

const getScoreBg = (score) => {
  if (score >= 70) return "bg-emerald-500";
  if (score >= 40) return "bg-amber-400";
  return "bg-red-400";
};

const getGrade = (score) => {
  if (score >= 85)
    return {
      label: "Excellent",
      color: "text-emerald-600",
      bg: "bg-emerald-50 border-emerald-200",
    };
  if (score >= 70)
    return {
      label: "Good",
      color: "text-teal-600",
      bg: "bg-teal-50 border-teal-200",
    };
  if (score >= 50)
    return {
      label: "Average",
      color: "text-amber-600",
      bg: "bg-amber-50 border-amber-200",
    };
  return {
    label: "Needs Work",
    color: "text-red-600",
    bg: "bg-red-50 border-red-200",
  };
};

// ── Sub-components ─────────────────────────────────────────────────────────
const StatCard = ({ label, value, sub, accent }) => (
  <div
    className={`bg-white rounded-2xl sm:rounded-3xl p-5 sm:p-7 border-l-4 ${accent} shadow-sm`}
  >
    <p className="text-[9px] sm:text-[10px] font-black text-slate-400 uppercase tracking-widest">
      {label}
    </p>
    <p className="text-2xl sm:text-4xl font-black text-slate-900 mt-1 leading-none">
      {value}
    </p>
    {sub && <p className="text-xs text-slate-400 mt-1">{sub}</p>}
  </div>
);

const ScoreBar = ({ label, score }) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      <span className={`text-sm font-black ${getScoreColor(score)}`}>
        {score}%
      </span>
    </div>
    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-700 ${getScoreBg(score)}`}
        style={{ width: `${score}%` }}
      />
    </div>
  </div>
);

// ── Main Component ─────────────────────────────────────────────────────────
function SessionReview() {
  const { sessionId } = useParams();
  const dispatch = useDispatch();
  const { activeSession, isLoading } = useSelector((state) => state.sessions);

  useEffect(() => {
    dispatch(getSessionById(sessionId));
  }, [dispatch, sessionId]);

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-4">
        <div className="animate-spin h-12 w-12 border-t-2 border-b-2 border-teal-500 rounded-full" />
        <p className="text-slate-400 font-bold uppercase tracking-widest text-sm animate-pulse">
          Loading Review...
        </p>
      </div>
    );
  }

  if (!activeSession || activeSession.status !== "completed") {
    return (
      <div className="max-w-xl mx-auto mt-16 p-8 bg-white rounded-3xl shadow-xl text-center border border-slate-100">
        <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto mb-4 text-3xl">
          ⏳
        </div>
        <h2 className="text-xl font-black text-slate-800 mb-2 uppercase tracking-tight">
          Report Not Ready
        </h2>
        <p className="text-slate-500 mb-8 text-sm">
          This session is still in progress or hasn't been completed yet.
        </p>
        <Link
          to="/"
          className="inline-block bg-teal-600 text-white px-8 py-3 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-teal-700 transition-all"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const { overallScore, metrics, role, level, questions, startTime, endTime } =
    activeSession;
  const grade = getGrade(overallScore);
  const submittedQs = questions.filter((q) => q.isSubmitted);
  const evaluatedQs = questions.filter((q) => q.isEvaluated);

  const barData = {
    labels: questions.map((_, i) => `Q${i + 1}`),
    datasets: [
      {
        label: "Technical",
        data: questions.map((q) => q.technicalScore || 0),
        backgroundColor: questions.map((q) =>
          (q.technicalScore || 0) >= 70 ? "#10b981" : "#f59e0b",
        ),
        borderRadius: 8,
        barThickness: 24,
      },
      {
        label: "Confidence",
        data: questions.map((q) => q.confidenceScore || 0),
        backgroundColor: questions.map((q) =>
          (q.confidenceScore || 0) >= 70 ? "#14b8a6" : "#fb923c",
        ),
        borderRadius: 8,
        barThickness: 24,
      },
    ],
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8 sm:space-y-12">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 border-b border-slate-100 pb-8">
        <div>
          <span className="text-[10px] font-black text-teal-600 uppercase tracking-widest">
            Interview Complete
          </span>
          <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tight mt-1 uppercase">
            {role}
          </h1>
          <p className="text-slate-400 font-semibold mt-1">
            {level} Level • {formatDuration(startTime, endTime)}
          </p>
        </div>
        {/* Grade badge */}
        <div
          className={`px-5 py-3 rounded-2xl border-2 ${grade.bg} text-center min-w-[120px]`}
        >
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
            Grade
          </p>
          <p className={`text-2xl font-black ${grade.color}`}>{grade.label}</p>
        </div>
      </div>

      {/* ── Stats row ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Overall Score"
          value={`${overallScore}%`}
          accent="border-teal-500"
        />
        <StatCard
          label="Avg Technical"
          value={`${metrics?.avgTechnical ?? 0}%`}
          accent="border-emerald-400"
        />
        <StatCard
          label="Avg Confidence"
          value={`${metrics?.avgConfidence ?? 0}%`}
          accent="border-blue-400"
        />
        <StatCard
          label="Answered"
          value={`${submittedQs.length}/${questions.length}`}
          sub={`${evaluatedQs.length} evaluated`}
          accent="border-slate-300"
        />
      </div>

      {/* ── Performance Chart ── */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-50">
        <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-6">
          Per-Question Performance
        </h3>
        <div className="h-56 sm:h-72">
          <Bar
            data={barData}
            options={{
              maintainAspectRatio: false,
              plugins: {
                legend: {
                  display: true,
                  position: "top",
                  labels: { font: { size: 11, weight: "bold" } },
                },
              },
              scales: {
                y: {
                  beginAtZero: true,
                  max: 100,
                  grid: { color: "#f8fafc" },
                  ticks: { font: { size: 11 } },
                },
                x: {
                  grid: { display: false },
                  ticks: { font: { size: 11, weight: "bold" } },
                },
              },
            }}
          />
        </div>
      </div>

      {/* ── Detailed Question Review ── */}
      <div className="space-y-5">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 flex items-center tracking-tight uppercase">
          <span className="w-9 h-9 bg-slate-900 text-white rounded-xl flex items-center justify-center mr-3 text-base">
            ✓
          </span>
          Full Answer Review
        </h2>

        {questions.map((q, index) => {
          const qGrade = getGrade((q.technicalScore + q.confidenceScore) / 2);
          return (
            <div
              key={index}
              className="bg-white rounded-2xl sm:rounded-3xl border border-slate-100 shadow-sm overflow-hidden"
            >
              {/* Question header */}
              <div className="bg-slate-900 px-6 py-4 flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                      Q{index + 1}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                        q.questionType === "coding"
                          ? "bg-blue-900/60 text-blue-300"
                          : "bg-teal-900/60 text-teal-300"
                      }`}
                    >
                      {q.questionType === "coding" ? "💻 Coding" : "🎤 Oral"}
                    </span>
                    {!q.isSubmitted && (
                      <span className="text-[10px] font-bold text-red-400 uppercase">
                        Skipped
                      </span>
                    )}
                  </div>
                  <p className="text-white font-semibold text-sm sm:text-base leading-snug">
                    {sanitizeText(q.questionText)}
                  </p>
                </div>
                <div
                  className={`shrink-0 px-3 py-1.5 rounded-xl border text-center ${qGrade.bg}`}
                >
                  <p className={`text-xs font-black ${qGrade.color}`}>
                    {qGrade.label}
                  </p>
                </div>
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                {/* Scores */}
                {q.isEvaluated ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <ScoreBar
                      label="Technical Score"
                      score={q.technicalScore}
                    />
                    <ScoreBar
                      label="Confidence Score"
                      score={q.confidenceScore}
                    />
                  </div>
                ) : (
                  <div className="bg-slate-50 rounded-xl p-3 text-center">
                    <p className="text-xs text-slate-400 font-semibold">
                      {q.isSubmitted ? "Evaluation pending" : "Not answered"}
                    </p>
                  </div>
                )}

                {/* User submission */}
                {(q.userSubmittedCode || q.userAnswerText) && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                      Your Answer
                    </p>
                    <div className="bg-slate-50 rounded-xl border border-slate-100 overflow-hidden">
                      {q.userSubmittedCode &&
                        q.userSubmittedCode !== "undefined" && (
                          <div className="p-4">
                            <p className="text-[10px] font-bold text-slate-400 uppercase mb-2">
                              Code
                            </p>
                            <pre className="text-xs font-mono text-slate-700 whitespace-pre-wrap overflow-x-auto">
                              {q.userSubmittedCode}
                            </pre>
                          </div>
                        )}
                      {q.userAnswerText && (
                        <div className="p-4 border-t border-slate-100">
                          <p className="text-[10px] font-bold text-slate-400 uppercase mb-2">
                            Transcript
                          </p>
                          <p className="text-sm text-slate-600 italic">
                            "{q.userAnswerText}"
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* AI Feedback & Ideal Answer */}
                {q.isEvaluated && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
                    <div className="space-y-2">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        AI Feedback
                      </p>
                      <div className="bg-teal-50 border-l-4 border-teal-500 p-4 rounded-r-xl text-sm text-slate-700 italic leading-relaxed">
                        "{q.aiFeedback}"
                      </div>
                    </div>
                    <div className="space-y-2">
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                        Ideal Answer
                      </p>
                      <pre className="bg-slate-900 text-slate-300 p-4 rounded-xl text-xs font-mono whitespace-pre-wrap leading-relaxed overflow-x-auto">
                        {q.idealAnswer}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Footer CTA ── */}
      <div className="flex flex-col sm:flex-row gap-4 pb-10">
        <Link
          to="/"
          className="flex-1 py-4 rounded-2xl font-black text-sm uppercase tracking-widest text-center bg-slate-900 hover:bg-slate-700 text-white transition-all"
        >
          ← Back to Dashboard
        </Link>
        <Link
          to="/"
          onClick={() => window.scrollTo(0, 0)}
          className="flex-1 py-4 rounded-2xl font-black text-sm uppercase tracking-widest text-center bg-teal-600 hover:bg-teal-700 text-white transition-all"
        >
          Start New Interview →
        </Link>
      </div>
    </div>
  );
}

export default SessionReview;
