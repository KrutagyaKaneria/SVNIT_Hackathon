"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "./context/AuthContext";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export default function Home() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    // If logged in, go to dashboard
    if (user && !authLoading) {
      router.push("/dashboard");
      return;
    }

    // Check for campaign ID in URL
    const params = new URLSearchParams(window.location.search);
    const campaignId = params.get("c");
    if (campaignId) {
      router.push(`/interview?c=${campaignId}`);
    }
  }, [router, user, authLoading]);

  async function handleStart(e) {
    e.preventDefault();
    if (!prompt.trim()) return;

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${API_URL}/api/start-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessPrompt: prompt.trim() }),
      });

      if (!res.ok) throw new Error("Failed to start session");

      const data = await res.json();

      // Store session data for the interview page
      sessionStorage.setItem(
        "testiflow_session",
        JSON.stringify({
          sessionId: data.sessionId,
          context: data.context,
          firstQuestion: data.firstQuestion,
          audioBase64: data.audioBase64,
        })
      );

      router.push("/interview");
    } catch (err) {
      console.error(err);
      setError("Something went wrong. Please check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-container">
      {/* Top Navigation */}
      <div style={{ position: "absolute", top: "2rem", right: "2rem", display: "flex", gap: "1rem", zIndex: 10 }}>
        {user ? (
          <Link href="/dashboard" className="btn btn-secondary" style={{ padding: "0.6rem 1.2rem", textDecoration: "none" }}>
            Dashboard →
          </Link>
        ) : (
          <>
            <Link href="/login" style={{ color: "var(--text-secondary)", textDecoration: "none", alignSelf: "center", fontSize: "0.9rem" }}>Login</Link>
            <Link href="/signup" className="btn btn-secondary" style={{ padding: "0.6rem 1.2rem", textDecoration: "none" }}>
              For Businesses
            </Link>
          </>
        )}
      </div>
      <div className="glass-card animate-fade-in-up">
        {/* Brand */}
        <div className="brand-logo">
          <div className="brand-icon">🎥</div>
          <span className="brand-name">TestiFlow</span>
        </div>

        {/* Hero */}
        <h1 className="heading-display">
          Collect Powerful
          <br />
          Video Testimonials
        </h1>
        <p className="text-body" style={{ marginBottom: "2rem" }}>
          Describe your business and let AI conduct a warm, engaging interview
          with your customer. Get authentic video testimonials in minutes.
        </p>

        {/* Form - Only visible to authenticated users (though they get redirected to dashboard) */}
        {user ? (
          <form onSubmit={handleStart}>
            <label
              htmlFor="business-prompt"
              className="text-small"
              style={{ display: "block", marginBottom: "0.5rem" }}
            >
              What should the testimonial be about?
            </label>
            <textarea
              id="business-prompt"
              className="input-field"
              placeholder='e.g. "Collect a testimonial for my pizza restaurant..."'
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={loading}
              rows={4}
            />

            {error && (
              <p style={{ color: "var(--error)", fontSize: "0.9rem", marginTop: "0.75rem" }}>
                {error}
              </p>
            )}

            <div className="action-bar" style={{ marginTop: "1.5rem" }}>
              <div className="text-small">
                ⏱ ~2 min interview &bull; 📹 4 questions
              </div>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading || !prompt.trim()}
                id="start-interview-btn"
              >
                {loading ? <span className="spinner" /> : "Start Interview →"}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ textAlign: "center", marginTop: "1rem" }}>
            <Link href="/login" className="btn btn-primary" style={{ width: "100%", textDecoration: "none" }}>
              Sign in to Create Campaigns
            </Link>
            <p className="text-small" style={{ marginTop: "1rem" }}>
              Collect authentic video testimonials in minutes with AI.
            </p>
          </div>
        )}
      </div>

      {/* Features */}
      <div
        className="animate-fade-in"
        style={{
          display: "flex",
          gap: "1rem",
          marginTop: "2rem",
          flexWrap: "wrap",
          justifyContent: "center",
          maxWidth: "600px",
        }}
      >
        {[
          { icon: "🤖", label: "AI-Powered Questions" },
          { icon: "🎙️", label: "Auto Transcription" },
          { icon: "🔒", label: "Secure & Private" },
        ].map((f) => (
          <div
            key={f.label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.5rem 1rem",
              background: "var(--bg-glass)",
              borderRadius: "var(--radius-full)",
              border: "1px solid var(--border-subtle)",
              fontSize: "0.85rem",
              color: "var(--text-secondary)",
            }}
          >
            {f.icon} {f.label}
          </div>
        ))}
      </div>
    </main>
  );
}
