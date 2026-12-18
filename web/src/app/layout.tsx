import type { Metadata } from "next";
import { ExternalRoleBar } from "@/components/demo-role";
import { FeedbackOverlay } from "@/components/dev/feedback-overlay";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "peopleDesk · Workspace & Hiring",
  description: "HR, Hiring ATS, Projects, Time tracking and Invoicing workspace.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <Providers>
          {children}
          <ExternalRoleBar />
          {process.env.NODE_ENV === "development" ? <FeedbackOverlay /> : null}
        </Providers>
      </body>
    </html>
  );
}
