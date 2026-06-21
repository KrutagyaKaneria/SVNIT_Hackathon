import "./globals.css";

export const metadata = {
  title: "TestiFlow – AI Video Testimonials",
  description:
    "Collect stunning video testimonials from your customers with AI-powered interviews. Smart questions, automatic transcription, effortless setup.",
};

import { AuthProvider } from "./context/AuthContext";

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <div className="aurora-bg" />
        <AuthProvider>
          {children}
        </AuthProvider>
      </body>
    </html>
  );
}
