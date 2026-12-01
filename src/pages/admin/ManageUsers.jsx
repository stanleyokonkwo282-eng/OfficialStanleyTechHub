import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import LoaderSpinner from "../../components/common/LoaderSpinner";
import useAuth from "../../hooks/useAuth";
import useAxiosSecure from "../../hooks/useAxiosSecure";

export default function AllUsers() {
  const [search, setSearch] = useState("");
  const queryClient = useQueryClient();
  const axiosSecure = useAxiosSecure();
  const [page, setPage] = useState(1);
  const { user } = useAuth();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["users", { page, search }],
    queryFn: async () => {
      const res = await axiosSecure.get("/users", { params: { search, page } });
      return res.data;
    },
    enabled: !!user?.email,
  });

  const makeAdmin = useMutation({
    mutationFn: async (id) => {
      return await axiosSecure.patch(`/users/admin/${id}`);
    },
    onSuccess: () => {
      toast.success("User promoted to admin");
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-teachers"] });
    },
    onError: () => toast.error("Failed to promote user"),
  });

  const makeTeacher = useMutation({
    mutationFn: async (id) => {
      return await axiosSecure.post(`/admin/teachers`, { userId: id });
    },
    onSuccess: () => {
      toast.success("Free teacher access granted until approval is removed");
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["admin-teachers"] });
    },
    onError: (error) => toast.error(error.response?.data?.message || "Could not grant teacher access"),
  });

  const handleSearch = (e) => {
    e.preventDefault();
    const text = e.target.search.value.trim();
    setPage(1);
    setSearch(text);
  };

  const handleMakeAdmin = (id) => {
    Swal.fire({
      icon: "question",
      title: "Are you sure?",
      text: "You want to make this user an admin!",
      showCancelButton: true,
      confirmButtonText: "Yes",
      background: "#18181b",
      color: "#fff",
      confirmButtonColor: "#facc15",
      cancelButtonColor: "#3f3f46",
    }).then((result) => {
      if (result.isConfirmed) {
        makeAdmin.mutate(id);
      }
    });
  };

  const handleMakeTeacher = (member) => {
    Swal.fire({
      icon: "question",
      title: "Grant free teacher access?",
      text: `Give ${member.name || member.displayName || "this member"} (${member.email}) teacher privileges, including unlimited chat and free calls, until you remove their approval? No payment is required.`,
      showCancelButton: true,
      confirmButtonText: "Yes, grant access",
      background: "#18181b",
      color: "#fff",
      confirmButtonColor: "#facc15",
      cancelButtonColor: "#3f3f46",
    }).then((result) => {
      if (result.isConfirmed) {
        makeTeacher.mutate(member._id);
      }
    });
  };

  const handleNextPage = () => {
    if (data?.hasNextPage) {
      setPage((prevPage) => prevPage + 1);
    } else {
      toast.error("No more pages available");
    }
  };

  const handlePrevPage = () => {
    if (page > 1) {
      setPage((prevPage) => prevPage - 1);
    } else {
      toast.error("You are already on the first page");
    }
  };

  if (isLoading) return <LoaderSpinner />;

  return (
    <div className="p-5 bg-black text-white min-h-screen">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-3xl font-semibold text-white">All Users</h2>

        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <input
            name="search"
            type="text"
            placeholder="Search by name or email"
            aria-label="Search by name or email"
            className="input input-bordered w-64 bg-zinc-900 border-zinc-700 text-white placeholder-gray-400 focus:outline-none focus:border-yellow-400"
          />
          <button
            className="btn bg-yellow-400 text-black border-none hover:bg-yellow-500"
            type="submit"
          >
            Search
          </button>
        </form>
      </div>

      {isError && <div role="alert" className="mb-4 text-red-300">Couldn’t load users. <button type="button" onClick={() => refetch()} className="underline">Retry</button></div>}
      {!isError && data?.users?.length === 0 && <p className="my-6 text-zinc-400">No users found. Try another name or email.</p>}
      <div className="overflow-x-auto">
        <table className="table w-full border border-zinc-800 bg-zinc-950 min-w-[1000px]">
          <thead>
            <tr className="bg-zinc-900 text-gray-300">
              <th>Image</th>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data?.users?.map((user) => (
              <tr key={user._id} className="border-t border-zinc-800 hover:bg-zinc-900">
                <td>
                  <div
                    className="w-10 h-10 rounded-full border-2 border-yellow-400 flex items-center justify-center text-white font-black text-sm bg-zinc-800"
                  >
                    {user.name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                </td>
                <td className="text-white">{user.name}</td>
                <td className="text-gray-300">{user.email}</td>
                <td>
                  <span
                    className={`text-sm badge ${
                      user.role === "admin"
                        ? "badge-success"
                        : user.role === "teacher"
                        ? "badge-error"
                        : "badge-warning"
                    }`}
                  >
                    {user.role || "user"}
                  </span>
                </td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="btn btn-sm bg-yellow-400 text-black border-none hover:bg-yellow-500 disabled:opacity-50"
                      onClick={() => handleMakeAdmin(user._id)}
                      disabled={user.role === "admin"}
                    >
                      {user.role === "admin" ? "Admin" : "Make Admin"}
                    </button>
                    <button
                      className="btn btn-sm bg-green-500 text-white border-none hover:bg-green-600 disabled:opacity-50"
                      onClick={() => handleMakeTeacher(user)}
                      disabled={user.role === "admin" || makeTeacher.isPending}
                    >
                      {user.role === "teacher" ? "Grant / restore free access" : "Make Teacher (Free)"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-center gap-4 items-center">
          <button
            disabled={page === 1}
            onClick={handlePrevPage}
            className="px-4 py-2 bg-zinc-900 border border-zinc-700 text-white rounded hover:bg-zinc-800 disabled:opacity-50"
          >
            Previous
          </button>
          <div className="px-4 py-2 border border-zinc-700 rounded bg-zinc-900 text-white">
            Page: {page} of {Math.max(1, data?.totalPages || 1)}
          </div>
          <button
            disabled={!data?.hasNextPage}
            onClick={handleNextPage}
            className="px-4 py-2 bg-zinc-900 border border-zinc-700 text-white rounded hover:bg-zinc-800 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}