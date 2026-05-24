import uvicorn
import os
import re
import json
import asyncio
import tempfile
from pathlib import Path
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from typing import Optional
from functools import partial
from groq import Groq

load_dotenv()

AI_SERVICE_PORT = int(os.getenv("AI_SERVICE_PORT", 8000))
GROQ_API_KEY    = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL      = "llama-3.1-8b-instant"
WHISPER_MODEL   = "whisper-large-v3-turbo"   # Groq's hosted Whisper — no ffmpeg needed

# ── Groq client ───────────────────────────────────────────────────────────────
groq_client = None
if GROQ_API_KEY:
    groq_client = Groq(api_key=GROQ_API_KEY)
    print(f"✅ Groq ready — LLM: {GROQ_MODEL} | STT: {WHISPER_MODEL}")
else:
    print("❌ GROQ_API_KEY not set in ai-service/.env")

app = FastAPI(title="AI Interviewer Microservice", version="5.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Schemas ───────────────────────────────────────────────────────────────────
class QuestionRequest(BaseModel):
    role:           str = "MERN Stack Developer"
    level:          str = "Junior"
    count:          int = 5
    interview_type: str = "coding-mix"

class QuestionResponse(BaseModel):
    questions:  list[str]
    model_used: str

class EvaluationRequest(BaseModel):
    question:      str
    question_type: str
    role:          str
    level:         str
    user_answer:   Optional[str] = None
    user_code:     Optional[str] = None

class EvaluationResponse(BaseModel):
    technicalScore:  int
    confidenceScore: int
    aiFeedback:      str
    idealAnswer:     str

class TranscribeResponse(BaseModel):
    text: str

class TranscribePathRequest(BaseModel):
    file_path: str   # absolute path saved by multer on Node side


# ── Helpers ───────────────────────────────────────────────────────────────────
def _parse_questions(raw: str, count: int) -> list[str]:
    lines = [
        line.strip(" -•*1234567890.):\t").strip()
        for line in raw.splitlines()
        if line.strip() and len(line.strip()) > 8
    ]
    seen, unique = set(), []
    for q in lines:
        if q.lower() not in seen:
            seen.add(q.lower())
            unique.append(q)
    return unique[:count]


def _extract_json(text: str) -> dict:
    text = re.sub(r"```(?:json)?", "", text).replace("```", "").strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group())
        except json.JSONDecodeError:
            pass
    raise ValueError("No valid JSON found")


def _groq_transcribe_file(file_path: str) -> str:
    """
    Transcribe audio using Groq's hosted Whisper API.
    ✅ No ffmpeg required — Groq handles all decoding on their end.
    Supports: webm, mp3, mp4, wav, ogg, flac, m4a
    """
    if not groq_client:
        return ""
    try:
        with open(file_path, "rb") as f:
            result = groq_client.audio.transcriptions.create(
                file=(os.path.basename(file_path), f),
                model=WHISPER_MODEL,
                language="en",
                response_format="text",
            )
        # Groq returns plain text when response_format="text"
        text = result if isinstance(result, str) else result.text
        return text.strip()
    except Exception as e:
        print(f"⚠️  Groq transcription error: {e}")
        return ""


# ── Routes ────────────────────────────────────────────────────────────────────
@app.get("/")
async def root():
    return {
        "groq":    groq_client is not None,
        "stt":     WHISPER_MODEL,
        "llm":     GROQ_MODEL,
    }


# ── 1. Generate Questions ─────────────────────────────────────────────────────
@app.post("/generate-questions", response_model=QuestionResponse)
async def generate_questions(request: QuestionRequest):
    if not groq_client:
        raise HTTPException(status_code=500, detail="GROQ_API_KEY missing")

    count    = max(5, min(request.count, 15))
    type_hint = (
        "Mix theoretical and practical coding/debugging questions."
        if request.interview_type == "coding-mix"
        else "Ask only verbal/theoretical questions — no coding tasks."
    )
    system = (
        "You are a senior technical interviewer. "
        "Output ONLY interview questions — one per line. "
        "No numbering, no bullets, no explanations. "
        "Each question must be a single sentence under 20 words."
    )
    user = (
        f"Generate exactly {count} interview questions for a {request.level} {request.role}.\n"
        f"{type_hint}\n"
        f"Return exactly {count} questions, one per line, nothing else."
    )
    loop = asyncio.get_event_loop()
    call = partial(
        groq_client.chat.completions.create,
        model=GROQ_MODEL,
        messages=[
            {"role": "system", "content": system},
            {"role": "user",   "content": user},
        ],
        max_tokens=count * 40,
        temperature=0.5,
    )
    try:
        response  = await loop.run_in_executor(None, call)
        raw       = response.choices[0].message.content.strip()
        questions = _parse_questions(raw, count)
        if not questions:
            raise HTTPException(status_code=500, detail="AI returned no questions.")
        return QuestionResponse(questions=questions, model_used=GROQ_MODEL)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ── 2a. Transcribe via PATH (called by Node after multer saves the file) ──────
@app.post("/transcribe-path", response_model=TranscribeResponse)
async def transcribe_from_path(body: TranscribePathRequest):
    """
    Node passes the absolute path of the multer-saved file.
    Python opens it and sends it to Groq's STT API.
    No binary re-transfer between Node and Python needed.
    """
    if not groq_client:
        return TranscribeResponse(text="")

    file_path = body.file_path
    if not os.path.exists(file_path):
        print(f"❌ File not found: {file_path}")
        return TranscribeResponse(text="")

    size = os.path.getsize(file_path)
    print(f"📝 Transcribing: {file_path} ({size} bytes)")

    if size == 0:
        print("❌ Audio file is empty")
        return TranscribeResponse(text="")

    loop = asyncio.get_event_loop()
    text = await loop.run_in_executor(
        None, lambda: _groq_transcribe_file(file_path)
    )
    print(f"✅ Transcript ({len(text)} chars): \"{text[:100]}\"")
    return TranscribeResponse(text=text)


# ── 2b. Transcribe via UPLOAD (fallback, kept for compatibility) ──────────────
@app.post("/transcribe", response_model=TranscribeResponse)
async def transcribe_audio(audio: UploadFile = File(...)):
    if not groq_client:
        return TranscribeResponse(text="")

    suffix   = Path(audio.filename).suffix if audio.filename else ".webm"
    tmp_path = None
    try:
        content = await audio.read()
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        print(f"📝 Transcribing upload ({len(content)} bytes)")
        loop = asyncio.get_event_loop()
        text = await loop.run_in_executor(
            None, lambda: _groq_transcribe_file(tmp_path)
        )
        print(f"✅ Transcript: \"{text[:100]}\"")
        return TranscribeResponse(text=text)
    except Exception as e:
        print(f"⚠️  Transcribe error: {e}")
        return TranscribeResponse(text="")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            os.unlink(tmp_path)


# ── 3. Evaluate Answer ────────────────────────────────────────────────────────
@app.post("/evaluate-answer", response_model=EvaluationResponse)
async def evaluate_answer(request: EvaluationRequest):
    if not groq_client:
        raise HTTPException(status_code=500, detail="GROQ_API_KEY missing")

    has_code   = bool(request.user_code   and request.user_code.strip())
    has_answer = bool(request.user_answer and request.user_answer.strip())

    if not has_code and not has_answer:
        return EvaluationResponse(
            technicalScore=0,
            confidenceScore=0,
            aiFeedback="No answer was provided for this question.",
            idealAnswer="Please attempt the question to receive feedback.",
        )

    answer_section = ""
    if has_answer:
        answer_section += f"\nVerbal Answer:\n{request.user_answer.strip()}"
    if has_code:
        answer_section += f"\n\nCode:\n```\n{request.user_code.strip()}\n```"

    system = """You are a strict but fair technical interviewer evaluating a candidate's answer.
Respond ONLY with a valid JSON object — no markdown, no preamble.
Exact format:
{
  "technicalScore": <integer 0-100>,
  "confidenceScore": <integer 0-100>,
  "aiFeedback": "<2-3 sentence constructive feedback>",
  "idealAnswer": "<concise ideal answer or code>"
}"""

    user = (
        f"Role: {request.role} | Level: {request.level} | Type: {request.question_type}\n"
        f"Question: {request.question}\n"
        f"{answer_section}\n\n"
        "Evaluate and return only the JSON."
    )

    loop = asyncio.get_event_loop()
    call = partial(
        groq_client.chat.completions.create,
        model=GROQ_MODEL,
        messages=[
            {"role": "system", "content": system},
            {"role": "user",   "content": user},
        ],
        max_tokens=600,
        temperature=0.3,
    )
    try:
        response = await loop.run_in_executor(None, call)
        raw      = response.choices[0].message.content.strip()
        data     = _extract_json(raw)
        return EvaluationResponse(
            technicalScore  = max(0, min(100, int(data.get("technicalScore",  0)))),
            confidenceScore = max(0, min(100, int(data.get("confidenceScore", 0)))),
            aiFeedback      = str(data.get("aiFeedback",  "Evaluation complete.")),
            idealAnswer     = str(data.get("idealAnswer", "See documentation for reference.")),
        )
    except Exception as e:
        print(f"⚠️  Evaluation error: {e}")
        return EvaluationResponse(
            technicalScore=50,
            confidenceScore=50,
            aiFeedback="Evaluation encountered an issue. Your answer was recorded.",
            idealAnswer="Evaluation unavailable at this time.",
        )


if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=AI_SERVICE_PORT, reload=True)
