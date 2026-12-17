import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "แดชบอร์ดแอดมิน — เป่ายิ้งฉุบ",
  description: "ระบบจัดการเซิร์ฟเวอร์สำหรับผู้ดูแลระบบเท่านั้น",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
