import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import HeadTag from "../../components/common/HeadTag";
import LoaderSpinner from "../../components/common/LoaderSpinner";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import useAuth from "../../hooks/useAuth";

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

export default function AdminManagePayouts() {
  const axiosSecure = useAxiosSecure();
  const { user } = useAuth();
  const [revealedAccount, setRevealedAccount] = useState(null);
  const [page, setPage] = useState(1);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-payouts", page],
    queryFn: async () => {
      const res = await axiosSecure.get(`/payouts/all?page=${page}&limit=20`);
      return res.data;
    },
  });

  const processMutation = useMutation({
    mutationFn: async ({ id, action, manualConfirmed, noTransferConfirmed, transferReference }) => {
      const res = await axiosSecure.post(`/payouts/${id}/process`, { action, manualConfirmed, noTransferConfirmed, transferReference }, { skipAuthRedirect: true });
      return res.data;
    },
    onSuccess: (result) => {
      toast.success(result?.message || "Payout updated");
      refetch();
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || "Failed to process payout");
    },
  });

  const handleProcess = (payout) => {
    const isPending = payout.status === "pending";
    const choices = isPending
      ? '<option value="claim">Claim before sending a manual transfer</option><option value="reject">Reject unpaid request</option>'
      : payout.status === "settling_paid"
        ? '<option value="approve">Resume recording the manual payment</option>'
        : payout.status === "settling_rejected"
          ? '<option value="reject">Resume rejecting the unpaid request</option>'
          : '<option value="approve">Record transfer already made</option><option value="reject">Reject unpaid claim</option>';
    Swal.fire({
      title: "Review Payout",
      html: `
        <div class="text-left">
          <p class="mb-2">Payout ID: <strong>${escapeHtml(payout._id)}</strong></p>
          <p class="mb-2">Teacher: <strong>${escapeHtml(payout.teacherEmail)}</strong></p>
          <p class="mb-2">Amount: <strong>₦${escapeHtml(Number(payout.amount || 0).toLocaleString())}</strong></p>
          <p class="mb-2">Bank: <strong>${escapeHtml(payout.bankName)}</strong></p>
          <p class="mb-3">Account: <strong>****${escapeHtml(String(payout.accountNumber || "").slice(-4))}</strong></p>
          <p class="mb-4 text-amber-300">The app does not send bank transfers. Claim the request before paying, and do not pay it twice.</p>
          <select id="payout-action" class="select select-bordered w-full bg-zinc-900 border-zinc-700 text-white">${choices}</select>
        </div>
      `,
      showCancelButton: true, confirmButtonText: "Continue",
      background: "#18181b", color: "#fff", confirmButtonColor: "#facc15", cancelButtonColor: "#3f3f46",
      preConfirm: () => document.getElementById("payout-action")?.value,
    }).then(async (result) => {
      if (!result.isConfirmed || !result.value) return;
      if (result.value === "claim") {
        const confirmation = await Swal.fire({
          title: "Claim this payout?", text: "Only the claiming administrator can finish it. No transfer will be sent by the app.",
          icon: "question", showCancelButton: true, confirmButtonText: "Claim for manual processing",
          background: "#18181b", color: "#fff", confirmButtonColor: "#facc15", cancelButtonColor: "#3f3f46",
        });
        if (confirmation.isConfirmed) processMutation.mutate({ id: payout._id, action: "claim" });
      } else if (result.value === "reject") {
        const confirmation = await Swal.fire({
          title: "Confirm no transfer was sent",
          text: "Only reject if no payment was sent or attempted. If its status is uncertain, do not release the balance; review it with support.",
          icon: "warning", showCancelButton: true, confirmButtonText: "No transfer was sent; reject",
          background: "#18181b", color: "#fff", confirmButtonColor: "#ef4444", cancelButtonColor: "#3f3f46",
        });
        if (confirmation.isConfirmed) processMutation.mutate({ id: payout._id, action: "reject", noTransferConfirmed: true });
      } else if (result.value === "approve") {
        const confirmation = await Swal.fire({
          title: "Already transferred?",
          text: "Only continue if you sent this payout outside the app. Enter the bank confirmation reference; the app cannot verify the transfer.",
          input: "text", inputLabel: "Bank transfer confirmation reference", inputValue: payout.manualTransferReference || "",
          inputAttributes: { maxlength: "120" },
          inputValidator: value => !value?.trim() || value.trim().length < 4 ? "Enter the transfer confirmation reference." : undefined,
          icon: "warning", showCancelButton: true, confirmButtonText: "Record payment already sent",
          background: "#18181b", color: "#fff", confirmButtonColor: "#facc15", cancelButtonColor: "#3f3f46",
        });
        if (confirmation.isConfirmed) processMutation.mutate({ id: payout._id, action: "approve", manualConfirmed: true, transferReference: confirmation.value.trim() });
      }
    });
  };

  if (isLoading) return <LoaderSpinner />;

  const payouts = data?.payouts || [];
  const ownsClaim = payout => Boolean(user?.email) && String(payout.processedBy || "").toLowerCase() === String(user.email).toLowerCase();
  const mayReveal = payout => payout.accountingVersion !== 2 || (payout.status !== "pending" && ownsClaim(payout));

  return (
    <>
      <HeadTag
        title="Manage Payouts | Creators Hub Academy"
        description="Manage teacher payout requests on Creators Hub Academy."
        path="/admin/payouts"
        noindex
      />
      <div className="p-6 bg-black text-white min-h-screen">
        <h2 className="text-3xl font-bold text-yellow-400 mb-2">Teacher Payouts</h2>
        <p className="text-gray-400 text-sm mb-6">Transfers are manual: claim before sending, then record the bank reference. If a transfer is uncertain, do not reject or pay again. Legacy requests require a balance review.</p>

        {payouts.length === 0 ? (
          <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-8 text-center">
            <p className="text-gray-400">No payout requests yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table w-full border border-zinc-800 bg-zinc-950">
              <thead>
                <tr className="bg-zinc-900 text-gray-300">
                  <th className="text-gray-300">Teacher</th>
                  <th className="text-gray-300">Amount</th>
                  <th className="text-gray-300">Bank</th>
                  <th className="text-gray-300">Account</th>
                  <th className="text-gray-300">Status</th>
                  <th className="text-gray-300">Date</th>
                  <th className="text-gray-300">Action</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((payout) => (
                  <tr key={payout._id} className="border-t border-zinc-800 hover:bg-zinc-900 text-gray-200">
                    <td className="text-white">{payout.teacherEmail}</td>
                    <td className="text-white">₦{payout.amount?.toLocaleString()}</td>
                    <td className="text-gray-400">{payout.bankName}</td>
                      <td className="text-gray-400">
                        <span>{mayReveal(payout) && revealedAccount === payout._id ? payout.accountNumber : `****${payout.accountNumber?.slice(-4) || ""}`}</span>
                        {mayReveal(payout) && revealedAccount === payout._id && <span className="block text-xs">{payout.accountName}</span>}
                        {mayReveal(payout) && (
                          <button type="button" onClick={() => setRevealedAccount(revealedAccount === payout._id ? null : payout._id)} className="block text-yellow-400 text-xs underline">
                            {revealedAccount === payout._id ? "Hide bank details" : "Show bank details"}
                          </button>
                        )}
                      </td>
                    <td>
                      <span className={`badge ${
                        payout.status === "completed" ? "badge-success" :
                        payout.status === "pending" ? "badge-warning" :
                        payout.status === "processing" ? "badge-info" :
                        payout.status === "rejected" ? "badge-error" :
                        "badge-ghost"
                      }`}>
                        {payout.status}
                      </span>
                    </td>
                    <td className="text-gray-400">{new Date(payout.createdAt).toLocaleDateString()}</td>
                    <td>
                      {payout.accountingVersion !== 2 && ["pending", "processing"].includes(payout.status) ? (
                        <span className="text-amber-400 text-xs">Legacy: review balance and transfer</span>
                      ) : payout.accountingVersion === 2 && payout.status === "pending" ? (
                        <button disabled={processMutation.isPending} onClick={() => handleProcess(payout)} className="btn btn-xs bg-yellow-400 text-black hover:bg-yellow-500 border-none">Review</button>
                      ) : payout.accountingVersion === 2 && ["processing", "settling_paid", "settling_rejected"].includes(payout.status) ? (
                        ownsClaim(payout) ? (
                          <button disabled={processMutation.isPending} onClick={() => handleProcess(payout)} className="btn btn-xs bg-yellow-400 text-black hover:bg-yellow-500 border-none">Resume</button>
                        ) : <span className="text-amber-400 text-xs">Claimed by {payout.processedBy || "another admin"}; review with support</span>
                      ) : payout.status === "reserving" ? (
                        <span className="text-amber-400 text-xs">Balance check: retry request</span>
                      ) : payout.status === "processing" ? (
                        <span className="text-gray-400 text-xs">Processing...</span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center gap-4 mt-4 text-sm">
              <button type="button" disabled={page <= 1} onClick={() => { setRevealedAccount(null); setPage(page - 1); }} className="btn btn-xs disabled:opacity-50">Previous</button>
              <span>Page {page} of {Math.max(1, data?.pagination?.totalPages || 1)}</span>
              <button type="button" disabled={page >= (data?.pagination?.totalPages || 1)} onClick={() => { setRevealedAccount(null); setPage(page + 1); }} className="btn btn-xs disabled:opacity-50">Next</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
