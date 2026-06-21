"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import confetti from "canvas-confetti";

export default function DonePage() {
    const router = useRouter();

    useEffect(() => {
        const done = sessionStorage.getItem("testiflow_done");
        if (!done) {
            router.replace("/");
            return;
        }

        // Professional Confetti Trigger
        const duration = 3 * 1000;
        const animationEnd = Date.now() + duration;
        const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 0 };

        function randomInRange(min, max) {
            return Math.random() * (max - min) + min;
        }

        const interval = setInterval(function () {
            const timeLeft = animationEnd - Date.now();

            if (timeLeft <= 0) {
                return clearInterval(interval);
            }

            const particleCount = 50 * (timeLeft / duration);
            confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 } });
            confetti({ ...defaults, particleCount, origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 } });
        }, 250);

        // Clean up session data after a moment
        return () => {
            clearInterval(interval);
            sessionStorage.removeItem("testiflow_session");
            sessionStorage.removeItem("testiflow_done");
        };
    }, [router]);

    return (
        <main className="page-container">
            <div className="glass-card animate-fade-in-up" style={{ textAlign: "center" }}>
                {/* Success Icon */}
                <div className="success-icon">✅</div>

                <h1 className="heading-display" style={{ fontSize: "2rem" }}>
                    Testimonial Recorded!
                </h1>

                <p
                    className="text-body"
                    style={{ maxWidth: "400px", margin: "0 auto 1.5rem" }}
                >
                    Your video testimonial has been saved successfully. Thank you for
                    sharing your experience!
                </p>

                {/* Stats */}
                <div
                    style={{
                        display: "flex",
                        justifyContent: "center",
                        gap: "2rem",
                        marginBottom: "2rem",
                    }}
                >
                    {[
                        { icon: "📹", label: "Video saved" },
                        { icon: "📝", label: "Transcript stored" },
                        { icon: "✨", label: "AI processed" },
                    ].map((s) => (
                        <div
                            key={s.label}
                            style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                gap: "0.3rem",
                            }}
                        >
                            <span style={{ fontSize: "1.5rem" }}>{s.icon}</span>
                            <span className="text-small">{s.label}</span>
                        </div>
                    ))}
                </div>

                {/* Action */}
                <div className="action-bar action-bar-center">
                    <button
                        className="btn btn-primary"
                        onClick={() => {
                            sessionStorage.removeItem("testiflow_session");
                            sessionStorage.removeItem("testiflow_done");
                            router.push("/");
                        }}
                        id="new-testimonial-btn"
                    >
                        Collect Another Testimonial
                    </button>
                </div>
            </div>
        </main>
    );
}
