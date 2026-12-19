import type { Metadata } from "next";
import "@fontsource-variable/public-sans";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";
import { Toaster } from "react-hot-toast";
import { Providers } from "@/components/providers/Providers";
import StorefrontFrame from "@/components/providers/StorefrontFrame";

export const metadata: Metadata = {
  title: {
    default: "E-Shop",
    template: "%s | E-Shop",
  },
  description:
    "Everyday products across electronics, fashion, home, beauty, and sport.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className="font-sans bg-paper text-ink antialiased"
        suppressHydrationWarning
      >
        <Providers>
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 3500,
              style: {
                background: "#0E1A2B",
                color: "#FFFFFF",
                borderRadius: "12px",
                fontSize: "0.875rem",
                fontFamily: "var(--font-sans)",
                padding: "12px 16px",
                boxShadow: "0 12px 28px -6px rgba(14, 26, 43, 0.28)",
              },
              success: {
                iconTheme: {
                  primary: "#12805C",
                  secondary: "#FFFFFF",
                },
              },
              error: {
                iconTheme: {
                  primary: "#C2321F",
                  secondary: "#FFFFFF",
                },
              },
            }}
          />
          <StorefrontFrame>{children}</StorefrontFrame>
        </Providers>
      </body>
    </html>
  );
}
