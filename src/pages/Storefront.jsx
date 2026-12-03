import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { Link, useParams } from "react-router";
import HeadTag from "../components/common/HeadTag";
import LoaderSpinner from "../components/common/LoaderSpinner";
import { registerTeacherReferralVisit } from "../utils/referralAttribution";

const API_BASE = String(import.meta.env.VITE_BASE_URL || "").replace(/\/$/, "");
const PAGE_SIZE = 12;

export default function Storefront() {
  const { referralCode = "" } = useParams();
  const [page, setPage] = useState(1);
  const [attributionReady, setAttributionReady] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["teacher-storefront", referralCode, page],
    queryFn: async () => {
      const response = await axios.get(`${API_BASE}/teachers/store/${encodeURIComponent(referralCode)}`, {
        params: { page, limit: PAGE_SIZE },
        timeout: 15000,
      });
      return response.data?.data;
    },
    enabled: Boolean(referralCode),
    retry: false,
  });

  const teacherCode = data?.teacher?.referralCode;
  useEffect(() => {
    if (!teacherCode) return undefined;
    let active = true;
    setAttributionReady(false);
    registerTeacherReferralVisit(teacherCode, { recordVisit: true })
      .catch(() => null)
      .finally(() => { if (active) setAttributionReady(true); });
    return () => { active = false; };
  }, [teacherCode]);

  if (isLoading) return <LoaderSpinner />;
  if (isError || !data?.teacher) {
    return (
      <main className="min-h-screen bg-black px-4 py-20 text-center text-white">
        <HeadTag title="Storefront not found | Creators Hub Academy" description="This teacher storefront is unavailable." noindex />
        <div className="mx-auto max-w-xl rounded-2xl border border-zinc-800 bg-zinc-950 p-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">Creators Hub Academy</p>
          <h1 className="mt-3 text-3xl font-black">Storefront not found</h1>
          <p className="mt-3 text-zinc-400">This link may be invalid, or the teacher profile is not currently approved.</p>
          <Link to="/courses" className="mt-6 inline-flex rounded-lg bg-amber-400 px-5 py-3 font-bold text-black hover:bg-amber-300">Browse all courses</Link>
        </div>
      </main>
    );
  }

  const teacher = data.teacher;
  const initials = String(teacher.displayName || "CH").trim().slice(0, 2).toUpperCase();
  const signupLink = `/signup?ref=${encodeURIComponent(teacher.referralCode)}`;

  return (
    <main className="min-h-screen bg-black text-white">
      <HeadTag
        title={`${teacher.displayName} | Teacher Storefront | Creators Hub Academy`}
        description={teacher.bio || `Explore approved courses by ${teacher.displayName} on Creators Hub Academy.`}
        path={`/store/${encodeURIComponent(teacher.referralCode)}`}
      />
      <section className="relative overflow-hidden border-b border-zinc-800 bg-gradient-to-br from-zinc-950 via-black to-amber-950/30">
        <div className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="relative mx-auto flex max-w-7xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-center md:py-16">
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-amber-400 bg-zinc-900 text-3xl font-black text-amber-300 shadow-xl shadow-amber-500/10">
            {initials}
            {teacher.photoURL && <img src={teacher.photoURL} alt={teacher.displayName} className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.remove(); }} />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-amber-400">Teacher storefront</p>
            <h1 className="mt-2 text-3xl font-black sm:text-5xl">{teacher.displayName}</h1>
            {(teacher.title || teacher.category) && <p className="mt-3 text-sm font-semibold text-zinc-300">{[teacher.title, teacher.category].filter(Boolean).join(" · ")}</p>}
            {teacher.bio && <p className="mt-4 max-w-3xl whitespace-pre-line leading-relaxed text-zinc-400">{teacher.bio}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              <a href="#approved-courses" className="rounded-lg bg-amber-400 px-5 py-3 text-sm font-bold text-black transition hover:bg-amber-300">Explore courses</a>
              <Link to={signupLink} className="rounded-lg border border-zinc-700 bg-zinc-900/70 px-5 py-3 text-sm font-bold text-white transition hover:border-amber-400">Create an account</Link>
            </div>
          </div>
          <div className="rounded-2xl border border-amber-400/20 bg-black/40 px-5 py-4 text-sm text-zinc-300">
            <p className="font-bold text-white">Approved courses only</p>
            <p className="mt-1 text-zinc-400">Browse this teacher’s published courses and enroll securely through Paystack.</p>
            {!attributionReady && <p className="mt-3 text-xs text-amber-300">Preparing your referral link…</p>}
          </div>
        </div>
      </section>

      <section id="approved-courses" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="mb-7 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-amber-400">Learn from {teacher.displayName}</p>
            <h2 className="mt-2 text-2xl font-black sm:text-3xl">Approved courses</h2>
          </div>
          <p className="text-sm text-zinc-400">{data.totalCourses || 0} course{data.totalCourses === 1 ? "" : "s"}</p>
        </div>

        {data.courses?.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.courses.map((course) => {
              const courseLink = `/courses/${course._id}?ref=${encodeURIComponent(teacher.referralCode)}`;
              const price = Number(course.price) || 0;
              return (
                <article key={course._id} className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 transition hover:-translate-y-0.5 hover:border-amber-400/60 hover:shadow-xl hover:shadow-amber-500/5">
                  <img
                    src={course.image || "/logo.png"}
                    alt={course.title}
                    loading="lazy"
                    decoding="async"
                    className="h-48 w-full bg-zinc-900 object-cover"
                    onError={(event) => { event.currentTarget.src = "/logo.png"; }}
                  />
                  <div className="flex flex-1 flex-col p-5">
                    {course.category && <p className="text-xs font-bold uppercase tracking-wide text-amber-400">{course.category}</p>}
                    <h3 className="mt-2 text-xl font-bold leading-snug">{course.title}</h3>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-zinc-400">{String(course.description || "Explore this approved course.").slice(0, 150)}{String(course.description || "").length > 150 ? "…" : ""}</p>
                    <div className="mt-5 flex items-center justify-between border-t border-zinc-800 pt-4">
                      <p className="text-lg font-black text-emerald-400">{price > 0 ? `₦${price.toLocaleString()}` : "Free"}</p>
                      <Link to={courseLink} className="rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-bold text-black transition hover:bg-amber-300">View course</Link>
                    </div>
                    <p className="mt-3 text-xs text-zinc-500">{Number(course.totalEnrollments || 0).toLocaleString()} enrolled</p>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-10 text-center">
            <p className="text-lg font-bold text-white">No approved courses yet</p>
            <p className="mt-2 text-sm text-zinc-400">Check back later for courses from this teacher.</p>
          </div>
        )}

        {data.totalPages > 1 && (
          <div className="mt-8 flex items-center justify-center gap-3">
            <button type="button" disabled={page <= 1} onClick={() => { setPage((value) => Math.max(1, value - 1)); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Previous</button>
            <span className="text-sm text-zinc-400">Page {page} of {data.totalPages}</span>
            <button type="button" disabled={!data.hasNextPage} onClick={() => { setPage((value) => value + 1); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="rounded-lg border border-zinc-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">Next</button>
          </div>
        )}
      </section>
    </main>
  );
}
