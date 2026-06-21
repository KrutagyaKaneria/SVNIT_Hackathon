"use client";

import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function Dashboard() {
    const { user, loading, logout } = useAuth();
    const [campaigns, setCampaigns] = useState([]);
    const [fetching, setFetching] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [name, setName] = useState("");
    const [prompt, setPrompt] = useState("");
    const [creating, setCreating] = useState(false);
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) router.push("/login");
        if (user) fetchCampaigns();
    }, [user, loading]);

    const fetchCampaigns = async () => {
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/campaigns`, {
                headers: { "Authorization": `Bearer ${localStorage.getItem("testiflow_token")}` },
            });
            const data = await res.json();
            setCampaigns(data);
        } catch (err) {
            console.error("Failed to fetch campaigns", err);
        } finally {
            setFetching(false);
        }
    };

    const createCampaign = async (e) => {
        e.preventDefault();
        setCreating(true);
        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/campaigns`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${localStorage.getItem("testiflow_token")}`
                },
                body: JSON.stringify({ name, businessPrompt: prompt }),
            });
            if (res.ok) {
                setShowModal(false);
                setName("");
                setPrompt("");
                fetchCampaigns();
            }
        } catch (err) {
            console.error("Create failed", err);
        } finally {
            setCreating(false);
        }
    };

    if (loading || fetching) return <main className="page-container"><h1>Loading Dashboard...</h1></main>;

    return (
        <main className="page-container" style={{ display: "block", paddingTop: "4rem" }}>
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "3rem", padding: "0 1rem" }}>
                <div>
                    <h1 className="heading-display">Dashboard</h1>
                    <p style={{ color: "var(--text-secondary)" }}>Welcome back, <span style={{ color: "var(--text-primary)", fontWeight: "600" }}>{user?.name}</span></p>
                </div>
                <button onClick={logout} className="btn btn-secondary">
                    Sign Out
                </button>
            </div>

            {/* Stats */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1.5rem", marginBottom: "3rem" }}>
                <div className="glass-card" style={{ padding: "1.5rem", textAlign: "center", maxWidth: "none" }}>
                    <h3 style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: "0.5rem" }}>Total Campaigns</h3>
                    <p style={{ fontSize: "2.5rem", fontWeight: "700", color: "var(--accent-primary)" }}>{campaigns.length}</p>
                </div>
                <div className="glass-card" style={{ padding: "1.5rem", textAlign: "center", maxWidth: "none" }}>
                    <h3 style={{ color: "var(--text-muted)", fontSize: "0.9rem", marginBottom: "0.5rem" }}>Total Testimonials</h3>
                    <p style={{ fontSize: "2.5rem", fontWeight: "700", color: "var(--success)" }}>
                        {campaigns.reduce((acc, c) => acc + parseInt(c.response_count || 0), 0)}
                    </p>
                </div>
                <div className="glass-card" style={{ padding: "1.5rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", border: "1px dashed var(--border-accent)", maxWidth: "none" }} onClick={() => setShowModal(true)}>
                    <span style={{ fontSize: "1rem", fontWeight: "600", color: "var(--accent-primary)" }}>+ New Campaign</span>
                </div>
            </div>

            {/* Campaigns Grid */}
            <h2 className="heading-sub" style={{ padding: "0 1rem" }}>My Campaigns</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(350px, 1fr))", gap: "2rem", marginTop: "1rem" }}>
                {campaigns.map((c) => (
                    <div key={c.id} className="glass-card" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1rem", maxWidth: "none" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                            <h3 style={{ fontSize: "1.25rem", fontWeight: "600", color: "var(--text-primary)" }}>{c.name}</h3>
                            <span className="status-badge">
                                {c.response_count} Responses
                            </span>
                        </div>
                        <p className="text-body" style={{ fontSize: "0.9rem", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: "2", WebkitBoxOrient: "vertical" }}>
                            {c.business_prompt}
                        </p>
                        <div style={{ display: "flex", gap: "1rem", marginTop: "1rem" }}>
                            <Link href={`/dashboard/campaign/${c.id}`} className="btn btn-primary" style={{ flex: 1 }}>
                                View Reels
                            </Link>
                            <button
                                onClick={() => navigator.clipboard.writeText(`${window.location.origin}/?c=${c.id}`).then(() => alert("Interview link copied!"))}
                                className="btn btn-secondary"
                                style={{ flex: 1 }}
                            >
                                Copy Link
                            </button>
                        </div>
                    </div>
                ))}

                {campaigns.length === 0 && !fetching && (
                    <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "5rem", color: "var(--text-muted)" }}>
                        <p style={{ fontSize: "1.2rem" }}>No campaigns yet. Create your first one to start collecting testimonials!</p>
                    </div>
                )}
            </div>

            {/* Modal */}
            {showModal && (
                <div style={{ position: "fixed", inset: "0", background: "rgba(0,0,0,0.8)", backdropFilter: "blur(10px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: "100" }}>
                    <div className="glass-card" style={{ maxWidth: "500px" }}>
                        <h2 className="heading-sub" style={{ marginBottom: "1.5rem" }}>Create Campaign</h2>
                        <form onSubmit={createCampaign} style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                            <div className="input-group">
                                <label style={{ color: "var(--text-secondary)", display: "block", marginBottom: "0.5rem" }}>Campaign Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. New Pizza Launch 🍕"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="input-field"
                                    style={{ minHeight: "auto" }}
                                    required
                                />
                            </div>
                            <div className="input-group">
                                <label style={{ color: "var(--text-secondary)", display: "block", marginBottom: "0.5rem" }}>Business Prompt (What is it about?)</label>
                                <textarea
                                    placeholder="e.g. A casual pizza place focused on authentic wood-fired sourdough pizzas..."
                                    value={prompt}
                                    onChange={(e) => setPrompt(e.target.value)}
                                    className="input-field"
                                    rows="4"
                                    required
                                />
                            </div>
                            <div style={{ display: "flex", gap: "1rem" }}>
                                <button type="submit" className="btn btn-primary" disabled={creating} style={{ flex: 1 }}>
                                    {creating ? <span className="spinner" /> : "Launch Campaign"}
                                </button>
                                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary" style={{ flex: 1 }}>
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </main>
    );
}
