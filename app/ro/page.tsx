import type { Metadata } from "next";
import HomePage from "@/components/HomePage";

const title = "Breloc din casetă Kodak cu pozele tale | PHOTOBRELOK";
const description =
  "6–10 poze de-ale tale pe film, într-o casetă Kodak. 250 lei, machetă gratuită în 24 de ore, breloc în 1–2 zile, plata la primire.";
const image = { url: "/opengraph-image.png", width: 1353, height: 748, alt: "Breloc din casetă Kodak cu pozele tale" };

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/ro", languages: { ru: "/", ro: "/ro", "x-default": "/" } },
  openGraph: { title, description, url: "/ro", siteName: "PHOTOBRELOK", locale: "ro_RO", type: "website", images: [image] },
  twitter: { card: "summary_large_image", title, description, images: [image.url] },
};

export default function HomeRo() {
  return <HomePage lang="ro" />;
}
