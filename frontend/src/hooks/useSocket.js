// frontend/src/hooks/useSocket.js
import { useEffect, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { socketUpdateSession } from "../features/sessions/sessionSlice";
import io from "socket.io-client";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:5001";

const useSocket = () => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const socketRef = useRef(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!user?._id || initializedRef.current) return;
    initializedRef.current = true;

    const socket = io(BACKEND_URL, {
      query: { userId: user._id },
      transports: ["websocket"],
      reconnection: false, // ✅ don't spam reconnect attempts
      timeout: 4000,
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      console.log("✅ Socket connected:", socket.id);
    });

    // ✅ Silently swallow connection errors — app works fine without socket
    socket.on("connect_error", () => {
      socket.disconnect();
    });

    // Optional real-time updates (bonus feature when socket server is running)
    socket.on("sessionUpdate", (payload) => {
      dispatch(socketUpdateSession(payload));
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      initializedRef.current = false;
    };
  }, [user?._id, dispatch]);

  return socketRef.current;
};

export default useSocket;
