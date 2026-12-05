import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Plus, Save, Trash2, X } from "lucide-react";
import { toast } from "react-toastify";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import { uploadPdf } from "../../utils/PdfUploadApi";

const EMPTY_LESSONS = [];

const createEmptyAsset = () => ({
  name: "",
  type: "download",
  content: "",
  description: "",
  language: "",
});

const normalizeAsset = (asset) => ({
  name: asset?.name || "",
  type: asset?.type || "download",
  content: asset?.content || "",
  description: asset?.description || "",
  language: asset?.language || "",
});

const isWebUrl = (value) => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return typeof value === "string" && value.startsWith("/uploads/") && !value.startsWith("//") && !value.split("/").includes("..");
  }
};

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

export default function ManageLessonResourcesModal({ course, isOpen, setIsOpen }) {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const [selectedLessonId, setSelectedLessonId] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [assets, setAssets] = useState([]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["course-resource-lessons", course?._id],
    queryFn: async () => {
      const response = await axiosSecure.get(`/lessons/manage/${course._id}`);
      return response.data;
    },
    enabled: isOpen && Boolean(course?._id),
  });

  const lessons = Array.isArray(data?.lessons) ? data.lessons : EMPTY_LESSONS;
  const selectedLesson = lessons.find((lesson) => lesson._id === selectedLessonId);

  useEffect(() => {
    if (!isOpen) return;
    if (!lessons.some((lesson) => lesson._id === selectedLessonId)) {
      setSelectedLessonId(lessons[0]?._id || "");
    }
  }, [isOpen, lessons, selectedLessonId]);

  useEffect(() => {
    if (!selectedLesson) return;
    setPdfUrl(selectedLesson.pdfUrl || "");
    setPdfFile(null);
    setAssets(Array.isArray(selectedLesson.assets) ? selectedLesson.assets.map(normalizeAsset) : []);
  }, [selectedLesson]);

  const saveMutation = useMutation({
    mutationFn: async () => {
      let nextPdfUrl = pdfUrl.trim();
      if (pdfFile) {
        const uploaded = await uploadPdf(pdfFile);
        if (!uploaded?.url) throw new Error("The PDF upload did not return a file URL.");
        nextPdfUrl = uploaded.url;
      }
      const response = await axiosSecure.patch(
        `/lessons/manage/${course._id}/${selectedLessonId}/resources`,
        { pdfUrl: nextPdfUrl, assets }
      );
      return response.data;
    },
    onSuccess: () => {
      toast.success("Lesson PDF and assets saved.");
      setPdfFile(null);
      queryClient.invalidateQueries({ queryKey: ["course-resource-lessons", course?._id] });
      queryClient.invalidateQueries({ queryKey: ["lessons", course?._id] });
    },
    onError: (saveError) => toast.error(getErrorMessage(saveError, "Could not save lesson resources.")),
  });

  const updateAsset = (index, changes) => {
    setAssets((current) => current.map((asset, assetIndex) =>
      assetIndex === index ? { ...asset, ...changes } : asset
    ));
  };

  const assetErrors = useMemo(() => assets.some((asset) =>
    !asset.name.trim() || !asset.content.trim() ||
    (asset.type !== "code" && !isWebUrl(asset.content.trim()))
  ), [assets]);
  const pdfUrlError = Boolean(pdfUrl.trim() && !isWebUrl(pdfUrl.trim()));
  const canSave = Boolean(selectedLessonId && !assetErrors && !pdfUrlError && !saveMutation.isPending);

  const handlePdfFileChange = (event) => {
    const file = event.target.files?.[0] || null;
    if (file && file.size > 10 * 1024 * 1024) {
      toast.error("PDF files must be 10 MB or smaller.");
      setPdfFile(null);
      event.target.value = "";
      return;
    }
    if (file && file.type !== "application/pdf") {
      toast.error("Choose a PDF file.");
      setPdfFile(null);
      event.target.value = "";
      return;
    }
    if (file) setPdfUrl("");
    setPdfFile(file);
  };

  if (!isOpen || !course) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saveMutation.isPending) setIsOpen(false);
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="lesson-resources-title"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-950 text-white shadow-2xl"
      >
        <header className="flex items-start justify-between gap-4 border-b border-zinc-800 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">Teacher Studio</p>
            <h2 id="lesson-resources-title" className="mt-1 text-xl font-bold">PDFs & lesson assets</h2>
            <p className="mt-1 text-sm text-zinc-400">{course.title || "Selected course"}</p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            disabled={saveMutation.isPending}
            className="rounded-lg p-2 text-zinc-400 transition hover:bg-zinc-800 hover:text-white disabled:opacity-50"
            aria-label="Close resources editor"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {isLoading ? (
          <div className="p-10 text-center text-zinc-400">Loading lessons…</div>
        ) : isError ? (
          <div className="p-6 text-center">
            <p className="text-sm text-rose-300">{getErrorMessage(error, "Could not load lessons for this course.")}</p>
            <button type="button" onClick={() => refetch()} className="mt-4 rounded-lg bg-zinc-800 px-4 py-2 text-sm hover:bg-zinc-700">Try again</button>
          </div>
        ) : lessons.length === 0 ? (
          <div className="p-8 text-center">
            <FileText className="mx-auto mb-3 h-10 w-10 text-amber-400" />
            <h3 className="font-semibold">No lessons are set up for this course yet</h3>
            <p className="mx-auto mt-2 max-w-lg text-sm text-zinc-400">Create or seed the course lessons first; then you can attach PDFs and assets to each lesson here.</p>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden md:grid-cols-[250px_minmax(0,1fr)]">
            <aside className="max-h-48 overflow-y-auto border-b border-zinc-800 p-3 md:max-h-none md:border-b-0 md:border-r">
              <p className="px-2 pb-2 text-xs font-bold uppercase tracking-wider text-zinc-500">Course lessons</p>
              <div className="space-y-1">
                {lessons.map((lesson) => (
                  <button
                    key={lesson._id}
                    type="button"
                    onClick={() => setSelectedLessonId(lesson._id)}
                    className={`w-full rounded-lg px-3 py-2 text-left transition ${selectedLessonId === lesson._id ? "bg-amber-400/15 text-amber-300" : "text-zinc-300 hover:bg-zinc-900"}`}
                  >
                    <span className="block text-[11px] text-zinc-500">Module {lesson.moduleNumber} · Lesson {lesson.lessonNumber}</span>
                    <span className="mt-0.5 block text-sm font-medium">{lesson.lessonTitle}</span>
                  </button>
                ))}
              </div>
            </aside>

            <div className="min-h-0 overflow-y-auto p-4 sm:p-6">
              {selectedLesson && (
                <>
                  <h3 className="mb-5 text-lg font-bold">{selectedLesson.lessonTitle}</h3>

                  <section className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                    <div className="flex items-start gap-3">
                      <FileText className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                      <div className="min-w-0 flex-1">
                        <h4 className="font-semibold">Lesson PDF</h4>
                        <p className="mt-1 text-xs text-zinc-400">Upload a PDF (up to 10 MB) or paste a public HTTPS link. It will appear in the student’s PDF tab.</p>
                        <label className="mt-4 block text-xs font-medium text-zinc-300" htmlFor="lesson-pdf-url">PDF URL</label>
                        <input
                          id="lesson-pdf-url"
                          type="url"
                          value={pdfFile ? "" : pdfUrl}
                          onChange={(event) => { setPdfUrl(event.target.value); setPdfFile(null); }}
                          disabled={Boolean(pdfFile)}
                          placeholder="https://…/lesson.pdf"
                          className="mt-1 w-full rounded-lg border border-zinc-700 bg-black px-3 py-2 text-sm outline-none focus:border-amber-400 disabled:opacity-50"
                        />
                        {pdfUrlError && <p className="mt-1 text-xs text-rose-300">Use a valid HTTP or HTTPS PDF URL.</p>}
                        <label className="mt-3 block text-xs font-medium text-zinc-300" htmlFor="lesson-pdf-file">Or upload a replacement PDF</label>
                        <input
                          id="lesson-pdf-file"
                          type="file"
                          accept="application/pdf,.pdf"
                          onChange={handlePdfFileChange}
                          className="mt-1 block w-full text-sm text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-800 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-zinc-700"
                        />
                        {pdfFile && <p className="mt-2 text-xs text-amber-300">Selected: {pdfFile.name} · uploads when you save</p>}
                        {(pdfUrl || pdfFile) && (
                          <button type="button" onClick={() => { setPdfUrl(""); setPdfFile(null); }} className="mt-2 text-xs text-rose-300 underline hover:text-rose-200">
                            Remove lesson PDF
                          </button>
                        )}
                      </div>
                    </div>
                  </section>

                  <section className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/70 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="font-semibold">Assets & Code</h4>
                        <p className="mt-1 text-xs text-zinc-400">Add a download URL, website link, GitHub repository, or code snippet.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAssets((current) => [...current, createEmptyAsset()])}
                        className="inline-flex items-center gap-2 rounded-lg border border-amber-400/40 px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-400/10"
                      >
                        <Plus className="h-4 w-4" /> Add asset
                      </button>
                    </div>

                    {assets.length === 0 ? (
                      <p className="mt-5 rounded-lg border border-dashed border-zinc-700 p-5 text-center text-sm text-zinc-500">No assets added yet. Use “Add asset” to attach one to this lesson.</p>
                    ) : (
                      <div className="mt-4 space-y-4">
                        {assets.map((asset, index) => (
                          <div key={`${selectedLessonId}-${index}`} className="rounded-lg border border-zinc-800 bg-black/60 p-4">
                            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
                              <label className="block text-xs font-medium text-zinc-300">
                                Asset name
                                <input
                                  value={asset.name}
                                  onChange={(event) => updateAsset(index, { name: event.target.value })}
                                  maxLength={120}
                                  placeholder="e.g. Canva starter template"
                                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-amber-400"
                                />
                              </label>
                              <label className="block text-xs font-medium text-zinc-300">
                                Type
                                <select
                                  value={asset.type}
                                  onChange={(event) => updateAsset(index, { type: event.target.value, content: "" })}
                                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-amber-400"
                                >
                                  <option value="download">Download URL</option>
                                  <option value="link">Website link</option>
                                  <option value="github">GitHub</option>
                                  <option value="code">Code snippet</option>
                                </select>
                              </label>
                              <button
                                type="button"
                                onClick={() => setAssets((current) => current.filter((_, assetIndex) => assetIndex !== index))}
                                className="mt-5 justify-self-start rounded-lg p-2 text-rose-300 hover:bg-rose-500/10"
                                aria-label={`Remove ${asset.name || "asset"}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <label className="mt-3 block text-xs font-medium text-zinc-300">
                              {asset.type === "code" ? "Code" : "URL"}
                              {asset.type === "code" ? (
                                <textarea
                                  value={asset.content}
                                  onChange={(event) => updateAsset(index, { content: event.target.value })}
                                  rows={5}
                                  maxLength={16000}
                                  placeholder="Paste the code students need for this lesson"
                                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs outline-none focus:border-amber-400"
                                />
                              ) : (
                                <input
                                  type="url"
                                  value={asset.content}
                                  onChange={(event) => updateAsset(index, { content: event.target.value })}
                                  placeholder="https://…"
                                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-amber-400"
                                />
                              )}
                            </label>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <label className="block text-xs font-medium text-zinc-300">
                                Description (optional)
                                <input
                                  value={asset.description}
                                  onChange={(event) => updateAsset(index, { description: event.target.value })}
                                  maxLength={500}
                                  placeholder="What is this resource for?"
                                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-amber-400"
                                />
                              </label>
                              {asset.type === "code" && (
                                <label className="block text-xs font-medium text-zinc-300">
                                  Language (optional)
                                  <input
                                    value={asset.language}
                                    onChange={(event) => updateAsset(index, { language: event.target.value })}
                                    maxLength={40}
                                    placeholder="javascript, html, python…"
                                    className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-amber-400"
                                  />
                                </label>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {assetErrors && <p className="mt-3 text-xs text-amber-300">Complete each asset name and content; URL-based assets need an HTTP or HTTPS URL.</p>}
                  </section>
                </>
              )}
            </div>
          </div>
        )}

        {lessons.length > 0 && !isError && !isLoading && (
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 px-5 py-4">
            <p className="text-xs text-zinc-500">Changes apply to this lesson and appear to enrolled students.</p>
            <button
              type="button"
              disabled={!canSave}
              onClick={() => saveMutation.mutate()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-black transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {saveMutation.isPending ? "Saving…" : "Save resources"}
            </button>
          </footer>
        )}
      </section>
    </div>
  );
}
