import "@/styles/fonts.css";
import "@/styles/globals.css";
import "@/styles/ticket.css";
import "@/styles/contrast.css";
import { getCurrentUser } from "@/lib/auth";
import { Navbar } from "@/components/layout/Navbar";
import { AnimatedWorldBackground } from "@/components/layout/AnimatedWorldBackground";
import { db } from "@/lib/db";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "CodeRift — 191 Problems. 3 Every Day. Beat Your Friends.",
  description:
    "A gamified DSA consistency platform built exclusively on Striver's SDE Sheet. Transform the 191-problem mountain into a daily 3-problem mission with private friend leaderboards, streaks, and seasons.",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

const themeScript = `
  (function() {
    try {
      var saved = localStorage.getItem('coderift-theme');
      if (saved) {
        document.documentElement.setAttribute('data-theme', saved);
      } else {
        var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        var theme = prefersDark ? 'dark' : 'dark';
        document.documentElement.setAttribute('data-theme', theme);
      }
    } catch (e) {}
  })();
`;

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch (err) {
    console.warn("RootLayout: getCurrentUser failed:", err);
  }

  let unreadCount = 0;
  if (user) {
    try {
      unreadCount = await db.notification.count({
        where: { userId: user.id, read: false },
      });
    } catch (err) {
      console.warn("RootLayout: notification.count failed:", err);
    }
  }

  return (
    <html
      lang="en"
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <AnimatedWorldBackground />
        <Navbar
          user={
            user
              ? {
                  id: user.id,
                  username: user.username,
                  email: user.email,
                  avatar: user.avatar,
                  xp: user.xp,
                  level: user.level,
                  currentStreak: user.currentStreak,
                  streakShields: user.streakShields,
                  role: user.role,
                }
              : null
          }
          unreadCount={unreadCount}
        />
        <main>{children}</main>
      </body>
    </html>
  );
}
