import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import LoaderSpinner from "../../components/common/LoaderSpinner";
import useAuth from "../../hooks/useAuth";
import useAxiosSecure from "../../hooks/useAxiosSecure";

export default function ManageTeachers() {
  const { user } = useAuth();
  const axiosSecure = useAxiosSecure();
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-teachers", page],
    queryFn: async () => (await axiosSecure.get("/teachers", { params: { page, limit: 10 } })).data,
    enabled: !!user,
  });
  const updateStatus = useMutation({
    mutationFn: async ({ id, status }) => axiosSecure.patch(`/change-teacher-status/${encodeURIComponent(id)}`, { status }),
    onSuccess: (_result, variables) => {
      toast.success(variables.status === "approved" ? "Free teacher access granted" : "Teacher approval removed");
      queryClient.invalidateQueries({ queryKey: ["admin-teachers"] });
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Could not update teacher access"),
  });

  const confirmChange = (teacher, status) => {
    const approving = status === "approved";
    Swal.fire({
      title: approving ? "Grant free teacher access?" : "Remove teacher approval?",
      text: approving
        ? `Give ${teacher.name || teacher.displayName || "this member"} (${teacher.email}) full teacher privileges and unlimited chat without a payment, until you remove approval.`
        : `Remove teacher privileges for ${teacher.name || teacher.displayName || "this member"} (${teacher.email}). Existing paid subscriptions are not cancelled or refunded automatically; a separately purchased chat pack is retained.`,
      icon: "question", showCancelButton: true,
      confirmButtonText: approving ? "Yes, grant access" : "Yes, remove approval",
      background: "#18181b", color: "#fff", confirmButtonColor: approving ? "#facc15" : "#dc2626",
      cancelButtonColor: "#3f3f46",
    }).then((result) => { if (result.isConfirmed) updateStatus.mutate({ id: teacher._id, status }); });
  };

  if (isLoading) return <LoaderSpinner />;
  if (isError) return <div className="min-h-screen bg-black p-6 text-white"><p role="alert">Couldn’t load teachers.</p><button type="button" onClick={() => refetch()} className="mt-3 rounded-lg bg-yellow-400 px-4 py-2 font-bold text-black">Retry</button></div>;
  const teachers = data?.teachers || [];

  return (
    <div className="min-h-screen bg-black p-4 text-white sm:p-6">
      <h2 className="text-2xl font-bold">All Teachers</h2>
      <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-400">Approve a person to grant free teacher access until you remove approval. To restore access to a previously selected person, use the grant button below or find them under <Link to="/dashboard/users" className="font-bold text-yellow-400 underline">All Users</Link>. Manage course approvals under <Link to="/dashboard/courses" className="font-bold text-yellow-400 underline">All Courses</Link>.</p>
      {teachers.length === 0 ? <p className="mt-8 text-zinc-400">No teachers on this page.</p> : (
        <div className="mt-6 overflow-x-auto">
          <table className="table min-w-[760px] w-full border border-zinc-800 bg-zinc-950">
            <thead><tr className="bg-zinc-900 text-zinc-300"><th>Name</th><th>Email</th><th>Approval</th><th>Actions</th></tr></thead>
            <tbody>{teachers.map((teacher) => (
              <tr key={teacher._id} className="border-t border-zinc-800">
                <td className="font-semibold">{teacher.name || teacher.displayName || "Academy member"}</td>
                <td className="text-zinc-400">{teacher.email}</td>
                <td><span className={`badge ${teacher.status === "approved" ? "badge-success" : "badge-warning"}`}>{teacher.status || "pending"}</span></td>
                <td><div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => confirmChange(teacher, "approved")} disabled={updateStatus.isPending} className="rounded-lg bg-yellow-400 px-3 py-2 text-xs font-bold text-black disabled:opacity-50">{teacher.status === "approved" ? "Grant / restore free access" : "Approve & grant free"}</button>
                  <button type="button" onClick={() => confirmChange(teacher, "rejected")} disabled={updateStatus.isPending} className="rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{teacher.status === "approved" ? "Remove approval" : "Reject"}</button>
                </div></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <div className="mt-6 flex items-center gap-3 text-sm">
        <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1} className="rounded-lg border border-zinc-700 px-3 py-2 disabled:opacity-40">Previous</button>
        <span>Page {page} of {Math.max(1, data?.totalPages || 1)}</span>
        <button type="button" onClick={() => setPage((current) => current + 1)} disabled={!data?.hasNextPage} className="rounded-lg border border-zinc-700 px-3 py-2 disabled:opacity-40">Next</button>
      </div>
    </div>
  );
}
