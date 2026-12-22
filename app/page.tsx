import type { Metadata } from "next";
import HomePage from "@/components/HomePage";

export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { ru: "/", ro: "/ro", "x-default": "/" } },
};

export default function Home() {
  return <HomePage lang="ru" />;
}
