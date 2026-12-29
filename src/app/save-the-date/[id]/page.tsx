import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond } from "next/font/google";
import { notFound } from "next/navigation";
import { SaveTheDate } from "../SaveTheDate";
import { namesForLink } from "../versions";

// PUBLIC page — no sign-in, by design. It reads and writes nothing in
// Firestore (see src/lib/saveTheDate.ts), so it adds no rules surface and no
// read cost. Everything it shows is on the card itself.
//
// One page, two versions: /save-the-date/{id} decides whose name comes first
// and which family's days are shown (see ../versions.ts). Everything else is shared, so any edit reaches both.

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
};

// Cormorant Garamond italic for the names: calligraphic but every letter legible
// (a true script made "S" and "J" indistinguishable).
const serif = Cormorant_Garamond({
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-serif",
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const names = namesForLink((await params).id);
  if (!names) return {};
  return {
    // Absolute base so WhatsApp/iMessage link previews can fetch the image.
    metadataBase: new URL("https://swara-weds-shivam.vercel.app"),
    title: `${names.shortNames} — Save the Date`,
    // No date here — link previews would give away the scratch reveal.
    description: `${names.partnerA} & ${names.partnerB} · Save the Date`,
    // Keep the private links out of Google. Doesn't affect WhatsApp previews.
    robots: { index: false },
    openGraph: {
      title: `${names.shortNames} — Save the Date`,
      description: "Tap to open your invitation.",
      images: ["/save-the-date/bg.jpg"],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#4d0f20",
};

// `?from=app` is added by the links inside weddingHQ and shows a back button.
export default async function SaveTheDatePage({ params, searchParams }: Props) {
  const { id } = await params;
  const { from } = await searchParams;
  const names = namesForLink(id);
  if (!names) notFound();
  return (
    <div className={serif.variable}>
      <SaveTheDate
        names={names}
        icsPath={`/save-the-date/${id}/calendar`}
        fromApp={from === "app"}
      />
    </div>
  );
}
