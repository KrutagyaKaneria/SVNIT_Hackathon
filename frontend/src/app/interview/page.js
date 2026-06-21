"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";
const MAX_QUESTIONS = 4;
const MAX_TIME_SECONDS = 120; // 2 minutes

export default function InterviewPage() {
    const router = useRouter();

    // Session state
    const [sessionId, setSessionId] = useState(null);
    const [currentQuestion, setCurrentQuestion] = useState("");
    const [currentAudio, setCurrentAudio] = useState(null); // To store current question audio for REPEAT
    const [questionNumber, setQuestionNumber] = useState(1);
    const [isLoading, setIsLoading] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [timeLeft, setTimeLeft] = useState(MAX_TIME_SECONDS);
    const [error, setError] = useState("");
    const [hasStarted, setHasStarted] = useState(false); // New: Manual start trigger

    // Refs
    const videoRef = useRef(null);
    const streamRef = useRef(null);
    const fullRecorderRef = useRef(null);
    const fullChunksRef = useRef([]);
    const answerRecorderRef = useRef(null);
    const answerChunksRef = useRef([]);
    const timerRef = useRef(null);
    const audioRef = useRef(null);
    const initDataRef = useRef(null);

    // ----------------------------
    // PRE-INIT: Load data but wait for "Start" click
    // ----------------------------
    useEffect(() => {
        async function loadData() {
            const raw = sessionStorage.getItem("testiflow_session");
            if (raw) {
                initDataRef.current = JSON.parse(raw);
            } else {
                // Try from query param
                const params = new URLSearchParams(window.location.search);
                const campaignId = params.get("c");
                if (campaignId) {
                    try {
                        const res = await fetch(`${API_URL}/api/start-session`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ campaignId }),
                        });
                        if (res.ok) {
                            initDataRef.current = await res.json();
                        } else {
                            router.replace("/");
                        }
                    } catch (err) {
                        router.replace("/");
                    }
                } else {
                    router.replace("/");
                }
            }
        }
        loadData();
    }, [router]);

    // ----------------------------
    // START INTERVIEW (Manual Trigger)
    // ----------------------------
    const startInterview = async () => {
        if (!initDataRef.current) return;

        const data = initDataRef.current;
        setSessionId(data.sessionId);
        setCurrentQuestion(data.firstQuestion);
        setCurrentAudio(data.audioBase64);
        setHasStarted(true);

        // 1. Start camera
        await startCamera();

        // 2. Play first question
        if (data.audioBase64) {
            playTTSAudio(data.audioBase64);
        }

        // 3. Start timer
        timerRef.current = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(timerRef.current);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
    };

    // Handle time's up
    useEffect(() => {
        if (timeLeft === 0 && sessionId) {
            endInterview();
        }
    }, [timeLeft, sessionId]);

    // ----------------------------
    // HELPERS (Repeat, Camera, etc)
    // ----------------------------
    const repeatQuestion = () => {
        if (currentAudio && !isSpeaking && !isLoading) {
            playTTSAudio(currentAudio);
        }
    };

    async function startCamera() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: 1280, height: 720, facingMode: "user" },
                audio: true,
            });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }

            const recorder = new MediaRecorder(stream, { mimeType: getSupportedMimeType() });
            fullRecorderRef.current = recorder;
            fullChunksRef.current = [];
            recorder.ondataavailable = (e) => { if (e.data.size > 0) fullChunksRef.current.push(e.data); };
            recorder.start(1000);
            setIsRecording(true);

            startAnswerRecording(stream);
        } catch (err) {
            setError("Camera access is required.");
        }
    }

    function getSupportedMimeType() {
        const types = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
        for (const type of types) { if (MediaRecorder.isTypeSupported(type)) return type; }
        return "";
    }

    function startAnswerRecording(stream) {
        if (!stream) return;
        const recorder = new MediaRecorder(stream, { mimeType: getSupportedMimeType() });
        answerChunksRef.current = [];
        recorder.ondataavailable = (e) => { if (e.data.size > 0) answerChunksRef.current.push(e.data); };
        recorder.start(500);
        answerRecorderRef.current = recorder;
    }

    function stopAnswerRecording() {
        return new Promise((resolve) => {
            const recorder = answerRecorderRef.current;
            if (!recorder || recorder.state === "inactive") {
                resolve(new Blob(answerChunksRef.current, { type: "audio/webm" }));
                return;
            }
            recorder.onstop = () => resolve(new Blob(answerChunksRef.current, { type: "audio/webm" }));
            recorder.stop();
        });
    }

    function playTTSAudio(base64Audio) {
        return new Promise((resolve) => {
            if (audioRef.current) {
                audioRef.current.pause();
            }
            setIsSpeaking(true);
            const audio = new Audio(`data:audio/mp3;base64,${base64Audio}`);
            audioRef.current = audio;
            audio.onended = () => { setIsSpeaking(false); resolve(); };
            audio.onerror = () => { setIsSpeaking(false); resolve(); };
            audio.play().catch(() => { setIsSpeaking(false); resolve(); });
        });
    }

    async function handleNext() {
        if (isLoading || isSpeaking) return;
        setIsLoading(true);
        setError("");

        try {
            const audioBlob = await stopAnswerRecording();
            const formData = new FormData();
            formData.append("sessionId", sessionId);
            formData.append("audio", audioBlob, "answer.webm");

            const res = await fetch(`${API_URL}/api/next-question`, {
                method: "POST",
                body: formData,
            });

            if (!res.ok) throw new Error("Failed to get next question");
            const data = await res.json();

            if (data.done) {
                await endInterview();
                return;
            }

            setCurrentQuestion(data.nextQuestion);
            setQuestionNumber(data.questionNumber);
            setCurrentAudio(data.audioBase64);

            if (data.audioBase64) {
                await playTTSAudio(data.audioBase64);
            }
            startAnswerRecording(streamRef.current);
        } catch (err) {
            setError("Failed to process. Try again.");
        } finally {
            setIsLoading(false);
        }
    }

    const endInterview = useCallback(async () => {
        setIsLoading(true);
        if (timerRef.current) clearInterval(timerRef.current);
        try { answerRecorderRef.current?.stop(); } catch { }

        const videoBlob = await new Promise((resolve) => {
            const recorder = fullRecorderRef.current;
            if (!recorder || recorder.state === "inactive") {
                resolve(new Blob(fullChunksRef.current, { type: "video/webm" }));
                return;
            }
            recorder.onstop = () => resolve(new Blob(fullChunksRef.current, { type: "video/webm" }));
            recorder.stop();
        });

        streamRef.current?.getTracks().forEach((t) => t.stop());

        try {
            const formData = new FormData();
            formData.append("sessionId", sessionId);
            formData.append("video", videoBlob, "testimonial.webm");

            await fetch(`${API_URL}/api/end-session`, {
                method: "POST",
                body: formData,
            });

            sessionStorage.setItem("testiflow_done", "true");
            router.push("/done");
        } catch (err) {
            setError("Failed to save video.");
            setIsLoading(false);
        }
    }, [sessionId, router]);

    function formatTime(seconds) {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, "0")}`;
    }

    const progress = ((MAX_TIME_SECONDS - timeLeft) / MAX_TIME_SECONDS) * 100;

    // ----------------------------
    // RENDER
    // ----------------------------
    return (
        <main className="interview-layout">
            {!hasStarted && (
                <div className="start-overlay">
                    <div className="glass-card" style={{ textAlign: "center", maxWidth: "450px" }}>
                        <div className="brand-logo" style={{ justifyContent: "center" }}>
                            <div className="brand-icon">🎥</div>
                            <span className="brand-name">TestiFlow</span>
                        </div>
                        <h2 className="heading-sub">Are you ready?</h2>
                        <p className="text-body" style={{ marginBottom: "2rem" }}>
                            We'll ask 4 questions to help you tell your story.
                            The interview takes about 2 minutes.
                        </p>
                        <button onClick={startInterview} className="btn btn-primary" style={{ width: "100%" }}>
                            Start Interview →
                        </button>
                    </div>
                </div>
            )}

            {/* Top Info Bar */}
            <div className="interview-overlay-top">
                <div className="brand-logo" style={{ marginBottom: 0 }}>
                    <div className="brand-icon">🎥</div>
                    <span className="brand-name">TestiFlow</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "1.5rem" }}>
                    <span className={`timer-display ${timeLeft < 20 ? 'danger' : ''}`}>
                        {formatTime(timeLeft)}
                    </span>
                    <div className="status-badge" style={{ background: "rgba(248, 113, 113, 0.1)", color: "var(--error)", border: "1px solid rgba(248, 113, 113, 0.2)" }}>
                        <span className="recording-dot" /> LIVE
                    </div>
                </div>
            </div>

            {/* LEFT PANEL: Assistant */}
            <div className="assistant-panel">
                <div className="assistant-orb">
                    <div className="orb-inner" />
                    {isSpeaking && (
                        <div className="visualizer" style={{ position: "absolute", bottom: "20%" }}>
                            {[...Array(6)].map((_, i) => (
                                <div
                                    key={i}
                                    className="visualizer-bar active"
                                    style={{ animationDelay: `${i * 0.1}s` }}
                                />
                            ))}
                        </div>
                    )}
                </div>

                <div className="question-overlay">
                    <div className="question-counter" style={{ justifyContent: "center", marginBottom: "1rem" }}>
                        {Array.from({ length: MAX_QUESTIONS }, (_, i) => (
                            <div key={i} className={`counter-dot ${i + 1 <= questionNumber ? 'active' : ''}`} />
                        ))}
                    </div>
                    <h2 className="question-text-modern animate-fade-in-up">
                        {currentQuestion}
                    </h2>

                    {isSpeaking && (
                        <p className="text-small" style={{ marginTop: "1rem", color: "var(--accent-secondary)" }}>
                            AI is speaking…
                        </p>
                    )}
                </div>
            </div>

            {/* RIGHT PANEL: Camera */}
            <div className="camera-panel">
                <video ref={videoRef} autoPlay muted playsInline />

                {/* Fixed controls overlay on camera or split? User said side by side. */}
                <div className="interview-controls">
                    <button
                        className="btn btn-secondary"
                        onClick={repeatQuestion}
                        disabled={isLoading || isSpeaking}
                    >
                        🔄 Repeat Q
                    </button>

                    <button
                        className="btn btn-primary"
                        onClick={handleNext}
                        disabled={isLoading || isSpeaking}
                    >
                        {isLoading ? <span className="spinner" /> : (questionNumber === MAX_QUESTIONS ? "Finish ✓" : "Next Question →")}
                    </button>

                    <button
                        className="btn btn-secondary"
                        onClick={endInterview}
                        style={{ background: "rgba(248, 113, 113, 0.1)", border: "1px solid rgba(248, 113, 113, 0.2)", color: "var(--error)" }}
                    >
                        End
                    </button>
                </div>
            </div>

            {error && (
                <div style={{ position: "fixed", bottom: "2rem", left: "2rem", background: "var(--error)", color: "#fff", padding: "1rem", borderRadius: "12px", zIndex: 100 }}>
                    {error}
                </div>
            )}
        </main>
    );
}
