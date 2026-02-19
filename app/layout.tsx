import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Trax',
  description: 'Collaborative playlist source of truth syncing to Spotify and Apple Music',
  manifest: '/manifest.webmanifest',
  themeColor: '#09090b',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Trax',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-950 text-gray-100 min-h-screen antialiased">
        {children}
      </body>
    </html>
  );
}
