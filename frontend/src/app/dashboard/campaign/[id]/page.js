"use client";

import { useState, useEffect } from "react";
import { useAuth } from "../../../context/AuthContext";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";

export default function CampaignDetail() {
    const { user, loading } = useAuth();
    const { id } = useParams();
    const [sessions, setSessions] = useState([]);
    const [fetching, setFetching] = useState(true);
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) router.push("/login");
        if (user && id) fetchSessions();
    }, [user, loading, id]);

    const fetchSessions = async () => {
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/campaigns/${id}/sessions`, {
                headers: { "Authorization": `Bearer ${localStorage.getItem("testiflow_token")}` },
            });
            const data = await res.json();
            setSessions(data);
        } catch (err) {
            console.error("Failed to fetch sessions", err);
        } finally {
            setFetching(false);
        }
    };

    const [uploading, setUploading] = useState(null);

    const postToInstagram = async (sessionId, videoUrl) => {
        if (!videoUrl) return alert("No video URL found.");
        setUploading(sessionId);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/post-reel`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    videoUrl: videoUrl,
                    caption: "Check out this amazing testimonial! 🚀 #TestiFlow"
                })
            });
            const data = await res.json();
            if (data.success) {
                alert("🚀 Reel posted to Instagram successfully!");
            } else {
                alert(`❌ Failed: ${data.error}`);
            }
        } catch (err) {
            console.error("Instagram post error", err);
            alert("❌ An error occurred while posting to Instagram.");
        } finally {
            setUploading(null);
        }
    };

    if (loading || fetching) return <main className="page-container"><h1>Loading Responses...</h1></main>;

    return (
        <main className="page-container" style={{ display: "block", paddingTop: "4rem" }}>
            <div style={{ marginBottom: "2rem", padding: "0 1rem" }}>
                <Link href="/dashboard" style={{ color: "var(--text-secondary)", textDecoration: "none", display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.5rem" }}>
                    ← Back to Dashboard
                </Link>
                <h1 className="heading-display">Campaign Results</h1>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(400px, 1fr))", gap: "2rem", padding: "0 1rem" }}>
                {sessions.map((s, idx) => (
                    <div key={s.id} className="glass-card" style={{ maxWidth: "none", padding: "1.5rem" }}>
                        <div style={{ position: "relative", width: "100%", aspectRatio: "9/16", background: "var(--bg-secondary)", borderRadius: "var(--radius-lg)", overflow: "hidden", border: "1px solid var(--border-subtle)" }}>
                            {s.final_reel_url || s.video_url ? (
                                <video
                                    src={s.final_reel_url || (s.video_url.startsWith('http') ? s.video_url : `${process.env.NEXT_PUBLIC_API_URL}${s.video_url}`)}
                                    controls
                                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                                />
                            ) : (
                                <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}>
                                    Video pending...
                                </div>
                            )}
                            <div style={{
                                position: "absolute",
                                top: "1rem",
                                left: "1rem",
                                background: s.final_reel_url ? "rgba(34, 197, 94, 0.8)" : "rgba(0,0,0,0.6)",
                                padding: "0.4rem 0.8rem",
                                borderRadius: "var(--radius-full)",
                                fontSize: "0.8rem",
                                color: "#fff",
                                backdropFilter: "blur(4px)",
                                border: "1px solid rgba(255,255,255,0.1)",
                                fontWeight: s.final_reel_url ? "600" : "normal"
                            }}>
                                {s.final_reel_url ? "✨ Final Reel" : `#${sessions.length - idx} Original`}
                            </div>

                            {/* Instagram Post Button */}
                            {(s.final_reel_url || s.video_url) && (
                                <button
                                    onClick={() => postToInstagram(s.id, s.final_reel_url || s.video_url)}
                                    disabled={uploading === s.id}
                                    style={{
                                        position: "absolute",
                                        bottom: "1rem",
                                        right: "1rem",
                                        background: "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)",
                                        border: "none",
                                        borderRadius: "var(--radius-full)",
                                        padding: "0.6rem 1rem",
                                        color: "#fff",
                                        fontSize: "0.85rem",
                                        fontWeight: "600",
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "0.5rem",
                                        cursor: "pointer",
                                        boxShadow: "0 4px 15px rgba(0,0,0,0.3)",
                                        transition: "transform 0.2s"
                                    }}
                                >
                                    {uploading === s.id ? "⏳ Posting..." : "📸 Share"}
                                </button>
                            )}
                        </div>

                        <div style={{ marginTop: "1.5rem" }}>
                            <h3 className="heading-sub" style={{ fontSize: "1.1rem", marginBottom: "1rem" }}>AI Summary & Transcript</h3>
                            <div style={{
                                background: "rgba(0,0,0,0.2)",
                                padding: "1.25rem",
                                borderRadius: "var(--radius-md)",
                                maxHeight: "250px",
                                overflowY: "auto",
                                fontSize: "0.9rem",
                                color: "var(--text-secondary)",
                                whiteSpace: "pre-wrap",
                                lineHeight: "1.6",
                                border: "1px solid var(--border-subtle)"
                            }}>
                                {s.transcript || "No transcript available."}
                            </div>
                            <div style={{ marginTop: "1rem", fontSize: "0.8rem", color: "var(--text-muted)" }}>
                                Collected on {new Date(s.created_at).toLocaleDateString()} at {new Date(s.created_at).toLocaleTimeString()}
                            </div>
                        </div>
                    </div>
                ))}

                {sessions.length === 0 && !fetching && (
                    <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "5rem", color: "var(--text-muted)" }}>
                        <p style={{ fontSize: "1.2rem" }}>No testimonials collected for this campaign yet.</p>
                    </div>
                )}
            </div>
        </main>
    );
}
