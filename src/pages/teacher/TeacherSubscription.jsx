import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import HeadTag from "../../components/common/HeadTag";
import LoaderSpinner from "../../components/common/LoaderSpinner";
import useAuth from "../../hooks/useAuth";
import useAxiosSecure from "../../hooks/useAxiosSecure";

export default function TeacherSubscription() {
  const { user } = useAuth();
  const axiosSecure = useAxiosSecure();
  const [renewing, setRenewing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["my-subscription", user?.email],
    queryFn: async () => {
      const res = await axiosSecure.get("/subscriptions/my-subscription");
      return res.data;
    },
    enabled: !!user?.email,
  });

  if (isLoading) return <LoaderSpinner />;
  if (isError) return <div className="min-h-[50vh] bg-black p-8 text-white"><p role="alert">We couldn’t check your teacher subscription. Please retry before paying again.</p><button type="button" onClick={() => refetch()} className="mt-4 rounded-lg bg-yellow-400 px-4 py-2 font-bold text-black">Retry</button></div>;

  const subscription = data?.subscription || null;
  const userSub = data?.user?.subscription || {};

  const getPlanDetails = (plan) => {
    switch (plan) {
      case "monthly":
        return { label: "Monthly", price: "₦12,500", period: "per month" };
      case "quarterly":
        return { label: "Quarterly", price: "₦33,750", period: "every 3 months", originalPrice: "₦37,500" };
      case "yearly":
        return { label: "Yearly", price: "₦135,000", period: "per year", originalPrice: "₦150,000" };
      default:
        return { label: "Free", price: "₦0", period: "" };
    }
  };

  const isActive = subscription?.status === "active" && !!subscription?.endDate && new Date(subscription.endDate).getTime() > Date.now();
  const isFreeGrant = subscription?.amount === 0 && String(subscription?.paystackReference || "").startsWith("ADMIN-FREE-");
  const planDetails = isFreeGrant ? { label: "Admin-granted access", price: "₦0", period: "" } : getPlanDetails(subscription?.plan || userSub?.plan);

  const handleRenew = async () => {
    try {
      setRenewing(true);
      const res = await axiosSecure.post("/subscriptions/renew");
      if (res.data?.authorizationUrl) {
        window.location.href = res.data.authorizationUrl;
      }
    } catch (err) {
      alert(err.response?.data?.message || "Could not start renewal. Please try again.");
    } finally {
      setRenewing(false);
    }
  };

  return (
    <>
      <HeadTag
        title="My Subscription | Creators Hub Academy"
        description="Manage your teacher subscription on Creators Hub Academy."
        path="/dashboard/subscription"
        noindex
      />
      <div className="min-h-screen bg-black py-8 px-4">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-3xl font-bold text-white mb-8">My Subscription</h2>

          {isActive ? (
            <div className="bg-zinc-950 border border-green-700 rounded-2xl p-8">
              <div className="flex items-center gap-3 mb-6">
                <span className="w-3 h-3 bg-green-400 rounded-full animate-pulse"></span>
                <span className="text-green-400 font-bold text-lg">Active Subscription</span>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div>
                  <p className="text-gray-400 text-sm">Plan</p>
                  <p className="text-white text-xl font-bold">{planDetails.label}</p>
                </div>
                <div>
                  <p className="text-gray-400 text-sm">Price</p>
                  <p className="text-white text-xl font-bold">{planDetails.price}</p>
                  {planDetails.originalPrice && (
                    <p className="text-gray-500 text-sm line-through">{planDetails.originalPrice}</p>
                  )}
                  <p className="text-gray-400 text-xs">{planDetails.period}</p>
                </div>
                <div>
                  <p className="text-gray-400 text-sm">Started</p>
                  <p className="text-white">
                    {subscription.startDate ? new Date(subscription.startDate).toLocaleDateString() : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400 text-sm">Expires</p>
                  <p className="text-white">
                    {subscription.endDate ? new Date(subscription.endDate).toLocaleDateString() : "—"}
                  </p>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-zinc-800">
                <p className="text-gray-400 text-sm mb-1">
                  Your subscription gives you full access to the teacher platform including course creation, student management, and earnings.
                </p>
                <p className="text-emerald-400 text-sm font-semibold mb-4">
                  ✓ Unlimited chat and voice notes included, with free voice and video calls — no separate chat pack needed. Access is valid through {new Date(subscription.endDate).toLocaleDateString()}.
                </p>
                <div className="flex flex-wrap gap-3">
                  <a
                    href="/dashboard/courses"
                    className="inline-block bg-yellow-400 text-black px-6 py-3 rounded-lg font-bold hover:bg-yellow-500 transition"
                  >
                    Go to Teacher Dashboard
                  </a>
                  <button
                    onClick={handleRenew}
                    disabled={renewing}
                    className="inline-block bg-zinc-800 text-white px-6 py-3 rounded-lg font-bold hover:bg-zinc-700 transition disabled:opacity-50"
                  >
                    {renewing ? "Starting renewal…" : "Renew Subscription"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-8 text-center">
              <div className="text-5xl mb-4">📋</div>
              <h3 className="text-2xl font-bold text-white mb-2">No Active Subscription</h3>
              <p className="text-gray-400 mb-6">
                You need an active subscription to access the teacher platform and start selling courses.
              </p>
              <a
                href="/become-teacher"
                className="inline-block bg-yellow-400 text-black px-6 py-3 rounded-lg font-bold hover:bg-yellow-500 transition"
              >
                Choose a Plan
              </a>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
