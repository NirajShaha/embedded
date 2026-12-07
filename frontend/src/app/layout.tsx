import type { Metadata } from "next";
import { Providers } from "@/app/providers";
import { AuthLayout } from "@/components/auth-layout";
import "./globals.css";

export const metadata: Metadata = {
  title: "Embedded Config — Security Setup",
  description:
    "Configure automotive ECU projects and run security test coverage.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased"
    >
      <body className="min-h-full bg-background text-foreground">
        <Providers>
          <AuthLayout>
            {children}
          </AuthLayout>
        </Providers>
      </body>
    </html>
  );
}
