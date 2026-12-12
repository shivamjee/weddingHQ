import { icsFile } from "@/lib/saveTheDate";
import { namesForLink } from "../../versions";

// The "Apple Calendar" link. Public and Firestore-free, like the page. Takes the
// same id as the page so the event title has the names in the same order.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const names = namesForLink((await params).id);
  if (!names) return new Response("Not found", { status: 404 });
  return new Response(icsFile(names), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="save-the-date.ics"',
    },
  });
}
