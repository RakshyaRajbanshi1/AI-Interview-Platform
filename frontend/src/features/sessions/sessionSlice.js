// frontend/src/features/sessions/sessionSlice.js
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axios from "axios";

const API_URL = `${import.meta.env.VITE_API_URL}/sessions/`;

const api = axios.create({
  baseURL: API_URL,
});

// ---------------- REQUEST INTERCEPTOR ----------------
api.interceptors.request.use((request) => {
  const user = JSON.parse(localStorage.getItem("user"));
  if (user && user.token) {
    request.headers.Authorization = `Bearer ${user.token}`;
  }
  return request;
});

// ---------------- RESPONSE INTERCEPTOR ----------------
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem("user");
      window.location.href = "/login";
    }
    return Promise.reject(error);
  },
);

// ---------------- INITIAL STATE ----------------
const initialState = {
  sessions: [],
  activeSession: null,
  isGenerating: false,
  isError: false,
  isLoading: false,
  message: "",
};

// ---------------- GET ALL SESSIONS ----------------
export const getSessions = createAsyncThunk(
  "sessions/getAll",
  async (_, thunkAPI) => {
    try {
      const response = await api.get("/");
      const cleanedSessions = response.data.filter(
        (s) => s.status !== "pending",
      );
      return cleanedSessions;
    } catch (error) {
      const message =
        error.response?.data?.message || error.message || error.toString();
      return thunkAPI.rejectWithValue(message);
    }
  },
);

// ---------------- CREATE SESSION ----------------
export const createSession = createAsyncThunk(
  "sessions/create",
  async (sessionData, thunkAPI) => {
    try {
      const response = await api.post("/", sessionData);
      return response.data;
    } catch (error) {
      const message =
        error.response?.data?.message || error.message || error.toString();
      return thunkAPI.rejectWithValue(message);
    }
  },
);

// ---------------- GET SESSION BY ID ----------------
export const getSessionById = createAsyncThunk(
  "sessions/getOne",
  async (sessionId, thunkAPI) => {
    try {
      const response = await api.get(`/${sessionId}`);
      return response.data;
    } catch (error) {
      const message =
        error.response?.data?.message || error.message || error.toString();
      return thunkAPI.rejectWithValue(message);
    }
  },
);

// ---------------- DELETE SESSION ----------------
export const deleteSession = createAsyncThunk(
  "sessions/delete",
  async (sessionId, thunkAPI) => {
    try {
      const response = await api.delete(`/${sessionId}`);
      return response.data.id;
    } catch (error) {
      const message =
        error.response?.data?.message || error.message || error.toString();
      return thunkAPI.rejectWithValue(message);
    }
  },
);

// ---------------- SUBMIT ANSWER ----------------
export const submitAnswer = createAsyncThunk(
  "sessions/submitAnswer",
  async ({ sessionId, formData }, thunkAPI) => {
    try {
      const response = await api.post(`/${sessionId}/submit-answer`, formData);
      return response.data;
    } catch (error) {
      const message =
        error.response?.data?.message || error.message || error.toString();
      return thunkAPI.rejectWithValue(message);
    }
  },
);

// ---------------- END SESSION ----------------
export const endSession = createAsyncThunk(
  "sessions/endSession",
  async (sessionId, thunkAPI) => {
    try {
      const response = await api.post(`/${sessionId}/end`);
      return response.data;
    } catch (error) {
      const message =
        error.response?.data?.message || error.message || error.toString();
      return thunkAPI.rejectWithValue(message);
    }
  },
);

// ---------------- SLICE ----------------
export const sessionSlice = createSlice({
  name: "sessions",
  initialState,

  reducers: {
    reset: (state) => {
      state.isError = false;
      state.message = "";
      state.isLoading = false;
      state.isGenerating = false;
    },

    socketUpdateSession: (state, action) => {
      const { status, message, session } = action.payload;
      state.message = message;
      if (status === "QUESTIONS_READY" || status === "GENERATION_FAILED") {
        state.isGenerating = false;
      }
      if (session) {
        state.activeSession = session;
      }
    },

    setActiveSession: (state, action) => {
      state.activeSession = action.payload;
    },
  },

  extraReducers: (builder) => {
    builder

      // ---------------- GET SESSIONS ----------------
      .addCase(getSessions.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(getSessions.fulfilled, (state, action) => {
        state.isLoading = false;
        state.sessions = action.payload;
      })
      .addCase(getSessions.rejected, (state, action) => {
        state.isLoading = false;
        state.isError = true;
        state.message = action.payload;
      })

      // ---------------- CREATE SESSION ----------------
      .addCase(createSession.pending, (state) => {
        state.isLoading = true;
        state.isGenerating = true;
        state.isError = false;
        state.message = "";
        state.activeSession = null;
      })
      .addCase(createSession.fulfilled, (state, action) => {
        state.isLoading = false;
        state.isGenerating = false; // ✅ FIX: was never set to false — button stuck forever
        state.activeSession = action.payload; // ✅ FIX: session with questions now stored
        // add to sessions list if not already there
        const exists = state.sessions.find((s) => s._id === action.payload._id);
        if (!exists) {
          state.sessions.unshift(action.payload);
        }
      })
      .addCase(createSession.rejected, (state, action) => {
        state.isLoading = false;
        state.isGenerating = false;
        state.isError = true;
        state.message = action.payload;
      })

      // ---------------- GET SESSION BY ID ----------------
      .addCase(getSessionById.fulfilled, (state, action) => {
        state.activeSession = action.payload;
      })

      // ---------------- DELETE SESSION ----------------
      .addCase(deleteSession.fulfilled, (state, action) => {
        state.isLoading = false;
        state.sessions = state.sessions.filter((s) => s._id !== action.payload);
      })

      // ---------------- SUBMIT ANSWER ----------------
      .addCase(submitAnswer.pending, (state) => {
        // keep app responsive
      })
      .addCase(submitAnswer.fulfilled, (state, action) => {
        state.isLoading = false;
        // ✅ backend now returns full session object
        if (action.payload && Array.isArray(action.payload.questions)) {
          state.activeSession = action.payload;
        }
      })
      .addCase(submitAnswer.rejected, (state, action) => {
        state.isError = true;
        state.message = action.payload;
      })

      // ---------------- END SESSION ----------------
      .addCase(endSession.fulfilled, (state, action) => {
        state.activeSession = action.payload;
        const idx = state.sessions.findIndex(
          (s) => s._id === action.payload._id,
        );
        if (idx !== -1) state.sessions[idx] = action.payload;
      });
  },
});

export const { reset, socketUpdateSession, setActiveSession } =
  sessionSlice.actions;

export default sessionSlice.reducer;
