import { useQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import HeadTag from "../../components/common/HeadTag";
import LoaderSpinner from "../../components/common/LoaderSpinner";
import useAxiosSecure from "../../hooks/useAxiosSecure";

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character]);

export default function AdminManagePayouts() {
  const axiosSecure = useAxiosSecure();
  const [revealedAccount, setRevealedAccount] = useState(null);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["admin-payouts"],
    queryFn: async () => {
      const res = await axiosSecure.get("/payouts/all");
      return res.data;
    },
  });

  const processMutation = useMutation({
    mutationFn: async ({ id, action, notes, manualConfirmed }) => {
      const res = await axiosSecure.post(`/payouts/${id}/process`, { action, notes, manualConfirmed });
      return res.data;
    },
    onSuccess: () => {
      toast.success("Payout updated");
      refetch();
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || "Failed to process payout");
    },
  });

  const handleProcess = (payout) => {
    const continuing = payout.status === "settling_paid" ? "approve" : payout.status === "settling_rejected" ? "reject" : null;
    const choices = continuing === "approve"
      ? '<option value="approve">Resume recording a transfer already made</option>'
      : continuing === "reject"
        ? '<option value="reject">Resume rejection</option>'
        : '<option value="approve">Record transfer already made</option><option value="reject">Reject and release reservation</option>';
    Swal.fire({
      title: "Review Payout",
      html: `
        <div class="text-left">
          <p class="mb-2">Teacher: <strong>${escapeHtml(payout.teacherEmail)}</strong></p>
          <p class="mb-2">Amount: <strong>₦${escapeHtml(Number(payout.amount || 0).toLocaleString())}</strong></p>
          <p class="mb-2">Bank: <strong>${escapeHtml(payout.bankName)}</strong></p>
          <p class="mb-3">Account: <strong>****${escapeHtml(String(payout.accountNumber || "").slice(-4))}</strong></p>
          <p class="mb-4 text-amber-300">This app does not send a bank transfer. Only record a payment after you have sent it outside the app.</p>
          <select id="payout-action" class="select select-bordered w-full bg-zinc-900 border-zinc-700 text-white">${choices}</select>
        </div>
      `,
      showCancelButton: true,
      confirmButtonText: "Continue",
      background: "#18181b", color: "#fff", confirmButtonColor: "#facc15", cancelButtonColor: "#3f3f46",
      preConfirm: () => document.getElementById("payout-action")?.value,
    }).then(async (result) => {
      if (!result.isConfirmed || !result.value) return;
      if (result.value === "approve") {
        const confirmation = await Swal.fire({
          title: "Already transferred?",
          text: "Confirm you already sent this payout outside the app. This action will not send money.",
          icon: "warning", showCancelButton: true, confirmButtonText: "Yes, record manual payment",
          background: "#18181b", color: "#fff", confirmButtonColor: "#facc15", cancelButtonColor: "#3f3f46",
        });
        if (!confirmation.isConfirmed) return;
      }
      processMutation.mutate({ id: payout._id, action: result.value, manualConfirmed: result.value === "approve" });
    });
  };

  if (isLoading) return <LoaderSpinner />;

  const payouts = data?.payouts || [];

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
        <p className="text-gray-400 text-sm mb-6">Transfers are manual. Record them only after payment; legacy requests require a balance review.</p>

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
                        <span>{revealedAccount === payout._id ? payout.accountNumber : `****${payout.accountNumber?.slice(-4) || ""}`}</span>
                        {revealedAccount === payout._id && <span className="block text-xs">{payout.accountName}</span>}
                        <button type="button" onClick={() => setRevealedAccount(revealedAccount === payout._id ? null : payout._id)} className="block text-yellow-400 text-xs underline">
                          {revealedAccount === payout._id ? "Hide bank details" : "Show bank details"}
                        </button>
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
                      ) : payout.accountingVersion === 2 && ["pending", "settling_paid", "settling_rejected"].includes(payout.status) ? (
                        <button disabled={processMutation.isPending} onClick={() => handleProcess(payout)} className="btn btn-xs bg-yellow-400 text-black hover:bg-yellow-500 border-none">
                          {payout.status === "pending" ? "Review" : "Resume"}
                        </button>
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
          </div>
        )}
      </div>
    </>
  );
}
