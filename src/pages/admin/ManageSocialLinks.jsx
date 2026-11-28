import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Link2, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import HeadTag from "../../components/common/HeadTag";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import useSocialLinks from "../../hooks/useSocialLinks";
import {
  ADMIN_SOCIAL_LINKS_QUERY_KEY,
  MAX_CUSTOM_SOCIAL_LINKS,
  MAX_SOCIAL_LABEL_LENGTH,
  MAX_SOCIAL_URL_LENGTH,
  isValidSocialLinksResponse,
  normalizeSocialUrl,
  SOCIAL_LINKS_QUERY_KEY,
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_BY_ID,
  validCustomSocialLabel,
} from "../../utils/socialLinks";

let customRowSequence = 0;
const customRow = (label = "", url = "") => ({ id: `custom-social-${++customRowSequence}`, label, url });

const draftFromSaved = (data) => {
  const fields = Object.fromEntries(SOCIAL_PLATFORMS.map(({ id }) => [id, ""]));
  const custom = [];
  for (const link of data.links) {
    if (link.platform === "custom" && custom.length < MAX_CUSTOM_SOCIAL_LINKS) {
      custom.push(customRow(link.label || "", link.url || ""));
    } else if (SOCIAL_PLATFORM_BY_ID.has(link.platform)) {
      fields[link.platform] = link.url || "";
    }
  }
  return { revision: data.revision, fields, custom };
};

const payloadFromDraft = (draft) => {
  const links = [];
  for (const platform of SOCIAL_PLATFORMS) {
    const value = draft.fields[platform.id].trim();
    if (!value) continue;
    const url = normalizeSocialUrl(value);
    if (!url) return { error: `Please enter a valid website URL for ${platform.label}.` };
    links.push({ platform: platform.id, url });
  }
  for (const row of draft.custom) {
    const label = row.label.trim();
    const value = row.url.trim();
    if (!label && !value) continue;
    if (!validCustomSocialLabel(label)) return { error: "Give each additional link a name of up to 40 characters." };
    const url = normalizeSocialUrl(value);
    if (!url) return { error: `Please enter a valid website URL for ${label}.` };
    links.push({ platform: "custom", label, url });
  }
  return { revision: draft.revision, links };
};

const inputClass = "w-full min-w-0 rounded-xl border border-zinc-700 bg-black px-4 py-3 text-sm text-white placeholder:text-zinc-600 outline-none transition focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400/20 disabled:opacity-60";

function SocialLinksEditor({ saved, reloadSaved, isReloading }) {
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState(() => draftFromSaved(saved));
  const [notice, setNotice] = useState(null);
  const [mustReload, setMustReload] = useState(false);

  const save = useMutation({
    mutationFn: async (payload) => {
      const { data } = await axiosSecure.put("/social-links", payload, { skipAuthRedirect: true });
      if (!isValidSocialLinksResponse(data)) {
        throw new Error("The server did not confirm the saved links.");
      }
      return data;
    },
    onMutate: async () => {
      // An older in-flight public read must not overwrite the newly saved footer.
      await Promise.all([
        queryClient.cancelQueries({ queryKey: SOCIAL_LINKS_QUERY_KEY }),
        queryClient.cancelQueries({ queryKey: ADMIN_SOCIAL_LINKS_QUERY_KEY }),
      ]);
    },
    onSuccess: (data) => {
      queryClient.setQueryData(SOCIAL_LINKS_QUERY_KEY, data);
      queryClient.setQueryData(ADMIN_SOCIAL_LINKS_QUERY_KEY, data);
      setDraft(draftFromSaved(data));
      setMustReload(false);
      setNotice({ kind: "success", text: "Social links saved. The footer on this page has been updated." });
    },
    onError: (error) => {
      const status = error?.response?.status;
      if (status === 409) {
        setMustReload(true);
        setNotice({ kind: "error", text: "Someone else changed the saved links. Your edits are still here; copy anything you need, then reload the latest links before saving." });
      } else if (!status || status >= 500) {
        setMustReload(true);
        setNotice({ kind: "error", text: "We couldn’t confirm whether the links were saved. Your edits are still here; reload the saved links to check before trying again." });
      } else {
        setNotice({ kind: "error", text: error?.response?.data?.message || "Could not save the links. Please check your access and try again." });
      }
    },
  });

  const updateField = (id, value) => {
    setDraft((current) => ({ ...current, fields: { ...current.fields, [id]: value } }));
    if (!mustReload) setNotice(null);
  };
  const updateCustom = (id, field, value) => {
    setDraft((current) => ({
      ...current,
      custom: current.custom.map((row) => row.id === id ? { ...row, [field]: value } : row),
    }));
    if (!mustReload) setNotice(null);
  };
  const addCustom = () => {
    setDraft((current) => ({ ...current, custom: [...current.custom, customRow()] }));
    if (!mustReload) setNotice(null);
  };
  const removeCustom = (id) => {
    setDraft((current) => ({ ...current, custom: current.custom.filter((row) => row.id !== id) }));
    if (!mustReload) setNotice(null);
  };
  const handleSubmit = (event) => {
    event.preventDefault();
    if (mustReload || save.isPending) return;
    const payload = payloadFromDraft(draft);
    if (payload.error) {
      setNotice({ kind: "error", text: payload.error });
      return;
    }
    setNotice(null);
    save.mutate(payload);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      {notice && (
        <div
          role={notice.kind === "error" ? "alert" : "status"}
          className={`mb-6 flex items-start gap-3 rounded-xl border p-4 text-sm ${notice.kind === "success" ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-200"}`}
        >
          {notice.kind === "success" ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /> : <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" />}
          <div>
            <p>{notice.text}</p>
            {mustReload && (
              <button type="button" onClick={reloadSaved} disabled={isReloading} className="mt-2 font-semibold underline underline-offset-4 disabled:opacity-60">
                {isReloading ? "Loading saved links…" : "Reload saved links (discards these edits)"}
              </button>
            )}
          </div>
        </div>
      )}

      <fieldset disabled={save.isPending || isReloading} className="min-w-0">
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-7" aria-labelledby="social-platforms-heading">
          <div className="mb-6">
            <h2 id="social-platforms-heading" className="text-lg font-bold text-white">Social platforms</h2>
            <p id="social-link-help" className="mt-1 text-sm leading-relaxed text-zinc-400">
              Paste the full link to each account. You can omit https://. Leave a field empty to hide it from the footer.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {SOCIAL_PLATFORMS.map((platform) => {
              const Icon = platform.icon;
              return (
                <div key={platform.id} className="min-w-0">
                  <label htmlFor={`social-${platform.id}`} className="mb-2 flex items-center gap-2 text-sm font-semibold text-zinc-200">
                    <Icon className="h-4 w-4 text-yellow-400" aria-hidden="true" /> {platform.label}
                  </label>
                  <input
                    id={`social-${platform.id}`}
                    type="text"
                    inputMode="url"
                    autoComplete="url"
                    maxLength={MAX_SOCIAL_URL_LENGTH}
                    placeholder={platform.placeholder}
                    value={draft.fields[platform.id]}
                    onChange={(event) => updateField(platform.id, event.target.value)}
                    aria-describedby="social-link-help"
                    className={inputClass}
                  />
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 sm:p-7" aria-labelledby="other-social-heading">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="other-social-heading" className="text-lg font-bold text-white">Other links</h2>
              <p className="mt-1 text-sm text-zinc-400">Add another platform or community with its name and URL.</p>
            </div>
            <button
              type="button"
              onClick={addCustom}
              disabled={draft.custom.length >= MAX_CUSTOM_SOCIAL_LINKS}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-semibold text-zinc-100 transition hover:border-yellow-400 hover:text-yellow-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" aria-hidden="true" /> Add another
            </button>
          </div>
          {draft.custom.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-zinc-700 p-4 text-sm text-zinc-500">No extra links added yet.</p>
          ) : (
            <div className="mt-5 space-y-4">
              {draft.custom.map((row, index) => (
                <div key={row.id} className="rounded-xl border border-zinc-800 bg-black/40 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Additional link {index + 1}</span>
                    <button type="button" onClick={() => removeCustom(row.id)} aria-label={`Remove additional link ${index + 1}`} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-red-300 hover:bg-red-500/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-300">
                      <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                    <div className="min-w-0">
                      <label htmlFor={`${row.id}-label`} className="mb-2 block text-sm font-semibold text-zinc-200">Name</label>
                      <input id={`${row.id}-label`} type="text" maxLength={MAX_SOCIAL_LABEL_LENGTH} placeholder="e.g. My community" value={row.label} onChange={(event) => updateCustom(row.id, "label", event.target.value)} className={inputClass} />
                    </div>
                    <div className="min-w-0">
                      <label htmlFor={`${row.id}-url`} className="mb-2 block text-sm font-semibold text-zinc-200">URL</label>
                      <input id={`${row.id}-url`} type="text" inputMode="url" autoComplete="url" maxLength={MAX_SOCIAL_URL_LENGTH} placeholder="https://example.com/community" value={row.url} onChange={(event) => updateCustom(row.id, "url", event.target.value)} className={inputClass} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button type="submit" disabled={mustReload} className="inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 px-6 py-3 font-bold text-black transition hover:bg-yellow-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-yellow-400 disabled:cursor-not-allowed disabled:opacity-50">
            <Save className="h-4 w-4" aria-hidden="true" /> {save.isPending ? "Saving…" : "Save social links"}
          </button>
          <p className="text-sm text-zinc-400">Changes appear in the site footer after saving.</p>
        </div>
      </fieldset>
    </form>
  );
}

export default function ManageSocialLinks() {
  // Keep the editable snapshot separate from the footer's possibly cached
  // public read. Dropping it on unmount makes the next admin visit fetch fresh.
  const queryClient = useQueryClient();
  const query = useSocialLinks({
    queryKey: ADMIN_SOCIAL_LINKS_QUERY_KEY,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: 0,
    gcTime: 0,
  });
  const [editorKey, setEditorKey] = useState(0);
  const [reloadError, setReloadError] = useState("");

  const reloadSaved = async () => {
    setReloadError("");
    const result = await query.refetch();
    if (result.isSuccess && result.data) {
      await queryClient.cancelQueries({ queryKey: SOCIAL_LINKS_QUERY_KEY });
      queryClient.setQueryData(SOCIAL_LINKS_QUERY_KEY, result.data);
      setEditorKey((key) => key + 1);
    } else {
      setReloadError("Could not reload the saved links. Your current edits have not been discarded.");
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 text-white sm:px-8 sm:py-10">
      <HeadTag title="Social Links | Creators Hub Academy" path="/dashboard/social-links" noindex />
      <div className="mb-8">
        <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-yellow-400"><Link2 className="h-4 w-4" aria-hidden="true" /> Website settings</p>
        <h1 className="text-2xl font-black sm:text-3xl">Social media links</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">Manage the Academy’s social accounts in one place. Saved links are public and appear in the footer across the site.</p>
      </div>
      {reloadError && <p role="alert" className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{reloadError}</p>}
      {!query.data && query.isPending ? (
        <div role="status" className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 text-sm text-zinc-300">Loading social links…</div>
      ) : !query.data ? (
        <div role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-200">
          <p>Could not load the saved social links. Please try again before editing.</p>
          <button type="button" onClick={() => query.refetch()} className="mt-3 inline-flex items-center gap-2 font-semibold underline underline-offset-4"><RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again</button>
        </div>
      ) : (
        <SocialLinksEditor key={editorKey} saved={query.data} reloadSaved={reloadSaved} isReloading={query.isFetching} />
      )}
    </main>
  );
}
