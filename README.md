# 🧠 AI-Powered Technical Interview Prepper

A full-stack application built from scratch to simulate real-world technical interviews. Practice answering conceptual and coding questions verbally and programmatically, and receive instant AI-driven feedback — transcription, scoring, and ideal answers — after every single question.

---

## ✨ Features

- **Customisable Interviews** — Choose your target role (MERN, Python, Data Science, Cybersecurity, and more), experience level (Junior / Mid-Level / Senior), question count (5 / 10 / 15), and interview type (Oral or Coding Mix).
- **Auto-Navigate to Interview** — After generating questions the app takes you straight into the interview room. No manual steps.
- **Hybrid Answer System**
  - 🎙️ **Voice Recording** — Speak your answer directly in the browser. Audio is transcribed automatically by Groq's hosted Whisper STT (`whisper-large-v3-turbo`). No ffmpeg installation required.
  - 💻 **Monaco Code Editor** — Solve coding questions in a full-featured editor with syntax highlighting. Language auto-selects based on your chosen role.
- **Instant AI Feedback per Question** — Immediately after submitting each answer, the AI returns:
  - ✅ Technical Score (0–100)
  - ✅ Confidence Score (0–100)
  - ✅ Constructive written feedback
  - ✅ Ideal answer / reference solution
- **Full Session Review** — After finishing the interview, a dedicated review page shows:
  - Overall score and grade badge (Excellent / Good / Average / Needs Work)
  - Bar chart comparing technical vs. confidence scores per question
  - Per-question breakdown with your submitted code, transcribed answer, AI feedback, and ideal answer
- **Session History** — Dashboard lists all past sessions with status, score, and quick resume or review.
- **Secure Authentication** — JWT-based registration and login. Google OAuth also supported.

---

## 🛠️ Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| React (Vite) | UI framework |
| Redux Toolkit | Global state management |
| Tailwind CSS | Styling |
| `@monaco-editor/react` | In-browser code editor |
| Chart.js / React-Chartjs-2 | Session performance charts |
| React Router Dom | Client-side routing |

### Backend (API Gateway)
| Technology | Purpose |
|---|---|
| Node.js + Express.js | REST API server |
| MongoDB + Mongoose | Database and ODM |
| JWT + bcryptjs | Authentication |
| Multer | Audio file upload handling |

### AI Microservice
| Technology | Purpose |
|---|---|
| Python 3.9+ + FastAPI | AI service framework |
| Groq API — `llama-3.1-8b-instant` | Question generation and answer evaluation |
| Groq API — `whisper-large-v3-turbo` | Speech-to-text transcription (no ffmpeg needed) |

---

## 📐 Architecture

```
Browser (React + Redux)
    │
    │  FormData (audio + code) over HTTP
    ▼
Node.js / Express  ←→  MongoDB
    │
    │  1. Saves audio via Multer to uploads/
    │  2. Sends file PATH as JSON → /transcribe-path
    │  3. Sends transcript + code as JSON → /evaluate-answer
    ▼
FastAPI (Python)
    │
    ├── /generate-questions  →  Groq LLM  →  question list
    ├── /transcribe-path     →  Groq Whisper STT  →  transcript text
    └── /evaluate-answer     →  Groq LLM  →  scores + feedback JSON
```

The Node service passes the **saved file path** to Python rather than re-uploading the binary — this eliminates Node.js `FormData`/`Blob` compatibility issues and is reliable across all platforms.

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v18+ and **npm**
- **Python** 3.9+ and **pip**
- **MongoDB** — local instance or Atlas URI
- **Groq API Key** — free at [console.groq.com](https://console.groq.com) (no credit card required, includes both LLM and Whisper STT)

> ✅ No Ollama, no local GPU, no ffmpeg required. Everything AI runs through the Groq cloud API.

---

### 1. Backend Setup (Node.js)

```bash
cd backend
npm install
```

Create `backend/.env`:
```env
PORT=5001
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
NODE_ENV=development
```

Start the server:
```bash
npm run server
```

---

### 2. AI Service Setup (Python)

```bash
cd ai-service
python -m venv venv

# Windows
venv\Scripts\activate

# Mac / Linux
source venv/bin/activate

pip install fastapi uvicorn groq python-dotenv
```

Create `ai-service/.env`:
```env
GROQ_API_KEY=gsk_your_key_here
AI_SERVICE_PORT=8000
```

Start the AI service:
```bash
python main.py
```

Verify it is running by visiting `http://127.0.0.1:8000` — you should see:
```json
{
  "groq": true,
  "stt": "whisper-large-v3-turbo",
  "llm": "llama-3.1-8b-instant"
}
```

---

### 3. Frontend Setup (React)

```bash
cd frontend
npm install
```

Create `frontend/.env`:
```env
VITE_API_URL=http://localhost:5001/api
```

Start the frontend:
```bash
npm run dev
```

---

### 4. Uploads Directory

Multer saves recorded audio here. Create it once:
```bash
mkdir -p backend/uploads
```

This is handled automatically on first server start, but creating it manually avoids any permissions issue.

---

## 🔑 Environment Variables Reference

| File | Variable | Description |
|---|---|---|
| `backend/.env` | `PORT` | Node server port (default 5001) |
| `backend/.env` | `MONGO_URI` | MongoDB connection string |
| `backend/.env` | `JWT_SECRET` | Secret for signing JWT tokens |
| `ai-service/.env` | `GROQ_API_KEY` | Groq API key from console.groq.com |
| `ai-service/.env` | `AI_SERVICE_PORT` | Python service port (default 8000) |
| `frontend/.env` | `VITE_API_URL` | Backend base URL |

---

## 📁 Project Structure

```
ai-interviewer/
├── frontend/                  # React + Vite
│   └── src/
│       ├── features/sessions/ # Redux slice + async thunks
│       ├── pages/
│       │   ├── Dashboard.jsx      # Session creation + history
│       │   ├── InterviewRunner.jsx # Live interview + instant feedback
│       │   └── SessionReview.jsx  # Full post-interview report
│       └── components/
│
├── backend/                   # Node.js + Express
│   ├── controllers/
│   │   ├── sessionController.js   # Core interview logic + AI calls
│   │   └── userController.js
│   ├── models/
│   │   ├── SessionModel.js
│   │   └── userModel.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   └── uploadMiddleware.js    # Multer config with auto-dir creation
│   └── uploads/               # Audio files saved here by Multer
│
└── ai-service/                # Python + FastAPI
    └── main.py                # /generate-questions, /transcribe-path, /evaluate-answer
```

---

## 🔄 Interview Flow

```
1. Dashboard → fill form → click "Start Interview"
2. Groq LLM generates questions (1–3 seconds)
3. Auto-navigate to interview room
4. For each question:
   a. Record voice answer (browser MediaRecorder)
   b. Optionally write code in Monaco editor
   c. Click "Submit Answer"
   d. Backend saves audio → Groq Whisper transcribes → Groq LLM evaluates
   e. Instant feedback card appears (scores + feedback + ideal answer)
   f. Click "Next Question →"
5. Click "Finish Interview & See Full Review"
6. Full session review page with charts and per-question breakdown
```

---

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.
