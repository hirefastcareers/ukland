import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UKLAND — every town is for sale",
  description:
    "Bid on a UK town. Your name on the deed — until someone pays more for it. 380 districts. No refunds.",
  openGraph: {
    title: "UKLAND — every town is for sale",
    description:
      "Bid on a UK town. Your name on the deed — until someone pays more for it.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-body">{children}</body>
    </html>
  );
}
