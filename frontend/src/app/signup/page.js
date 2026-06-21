"use client";

import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import Link from "next/link";

export default function SignupPage() {
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const { login } = useAuth();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError("");

        try {
            const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/signup`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, email, password }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Signup failed");

            login(data.user, data.token);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="page-container">
            <div className="glass-card" style={{ maxWidth: "450px" }}>
                <h1 className="heading-display" style={{ textAlign: "center", marginBottom: "1rem" }}>
                    Join TestiFlow
                </h1>
                <p style={{ color: "var(--text-secondary)", textAlign: "center", marginBottom: "2rem" }}>
                    Start collecting world-class testimonials
                </p>

                {error && (
                    <div style={{ backgroundColor: "rgba(248, 113, 113, 0.1)", color: "var(--error)", padding: "1rem", borderRadius: "var(--radius-md)", marginBottom: "1.5rem", textAlign: "center", border: "1px solid rgba(248, 113, 113, 0.2)" }}>
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                    <div className="input-group">
                        <label style={{ display: "block", marginBottom: "0.5rem", color: "var(--text-primary)", fontWeight: "500" }}>Full Name</label>
                        <input
                            type="text"
                            placeholder="John Doe"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="input-field"
                            style={{ minHeight: "auto" }}
                            required
                        />
                    </div>

                    <div className="input-group">
                        <label style={{ display: "block", marginBottom: "0.5rem", color: "var(--text-primary)", fontWeight: "500" }}>Email Address</label>
                        <input
                            type="email"
                            placeholder="name@company.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="input-field"
                            style={{ minHeight: "auto" }}
                            required
                        />
                    </div>

                    <div className="input-group">
                        <label style={{ display: "block", marginBottom: "0.5rem", color: "var(--text-primary)", fontWeight: "500" }}>Password</label>
                        <input
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="input-field"
                            style={{ minHeight: "auto" }}
                            required
                        />
                    </div>

                    <button type="submit" className="btn btn-primary" disabled={loading} style={{ width: "100%" }}>
                        {loading ? <span className="spinner" /> : "Create Account"}
                    </button>
                </form>

                <p style={{ marginTop: "2rem", textAlign: "center", color: "rgba(255,255,255,0.6)" }}>
                    Already have an account?{" "}
                    <Link href="/login" style={{ color: "var(--accent-primary)", textDecoration: "none", fontWeight: "600" }}>
                        Sign in
                    </Link>
                </p>
            </div>
        </main>
    );
}
