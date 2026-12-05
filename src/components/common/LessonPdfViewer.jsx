import { ExternalLink, FileText } from "lucide-react";

function resolvePdfUrl(pdfUrl) {
  const value = typeof pdfUrl === "string" ? pdfUrl.trim() : "";
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;

  const apiBase = import.meta.env.VITE_BASE_URL || "";
  const assetBase = apiBase.replace(/\/api\/?$/i, "");
  return `${assetBase}${value.startsWith("/") ? "" : "/"}${value}`;
}

export default function LessonPdfViewer({
  pdfUrl,
  lessonTitle = "Lesson document",
  moduleNumber,
  lessonNumber,
}) {
  const resolvedUrl = resolvePdfUrl(pdfUrl);
  const lessonLocation = [
    moduleNumber ? `Module ${moduleNumber}` : "",
    lessonNumber ? `Lesson ${lessonNumber}` : "",
  ].filter(Boolean).join(" • ");

  if (!resolvedUrl) {
    return (
      <section className="w-full rounded-2xl border border-zinc-800 bg-zinc-900/80 p-8 text-center text-white">
        <FileText aria-hidden="true" className="mx-auto mb-3 h-10 w-10 text-amber-400" />
        <h3 className="text-lg font-bold">No PDF attached to this lesson yet</h3>
        <p className="mx-auto mt-2 max-w-lg text-sm text-zinc-400">
          The PDF document will appear here after the instructor adds one to this lesson.
        </p>
      </section>
    );
  }

  return (
    <section className="w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 text-white shadow-xl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-4 py-4 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <FileText aria-hidden="true" className="h-6 w-6 shrink-0 text-amber-400" />
          <div className="min-w-0">
            <h3 className="truncate font-bold">{lessonTitle}</h3>
            {lessonLocation && <p className="mt-0.5 text-xs text-zinc-400">{lessonLocation}</p>}
          </div>
        </div>
        <a
          href={resolvedUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-black transition hover:bg-amber-300"
        >
          <ExternalLink aria-hidden="true" className="h-4 w-4" />
          Open / download PDF
        </a>
      </header>
      <iframe
        src={resolvedUrl}
        title={`${lessonTitle} PDF`}
        className="h-[70vh] min-h-[420px] w-full bg-white"
        loading="lazy"
        referrerPolicy="no-referrer"
      />
      <p className="border-t border-zinc-800 px-4 py-3 text-center text-xs text-zinc-400">
        If the preview is blocked by the file host, use “Open / download PDF” above.
      </p>
    </section>
  );
}
