import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./sidebar.css";
import { Providers } from "./providers";
import LayoutShell from "@/components/layout/LayoutShell";
import Sidebar from "@/components/layout/Sidebar";
import Navbar from "@/components/layout/Navbar";
import { SidebarProvider } from "@/context/SidebarContext";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Opus Bloc User",
  description: "User console",
};

// Apply the saved theme before first paint so dark mode doesn't flash light
const themeScript = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;
const sidebarScript = `try{document.documentElement.dataset.sidebar=localStorage.getItem("opus-sidebar-layout-v2")==="collapsed"?"collapsed":"expanded"}catch(e){document.documentElement.dataset.sidebar="expanded"}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: sidebarScript }} />
      </head>
      <body className={`${plusJakartaSans.variable} antialiased`}>
        <Providers>
          <SidebarProvider>
            <LayoutShell sidebar={<Sidebar />} topbar={<Navbar />}>
              {children}
            </LayoutShell>
          </SidebarProvider>
        </Providers>
      </body>
    </html>
  );
}
