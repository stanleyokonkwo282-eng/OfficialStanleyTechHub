import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import HeadTag from "../../components/common/HeadTag";
import LoaderSpinner from "../../components/common/LoaderSpinner";
import useAuth from "../../hooks/useAuth";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import { needsTeacherReview, readTeacherAccess } from "../../utils/teacherAccess";

export default function TeacherSubscription() {
  const { user } = useAuth();
  const axiosSecure = useAxiosSecure();
  const [renewing, setRenewing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelConfirmation, setShowCancelConfirmation] = useState(false);
  const [cancellationMessage, setCancellationMessage] = useState("");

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
  const pendingReference = data?.pendingVerificationReference || "";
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

  // The backend's effective decision distinguishes an indefinite admin grant
  // from a paid plan and prevents old cancelled grants appearing active.
  const access = data?.teacherAccess;
  const { active: isActive, isFreeGrant } = readTeacherAccess(access, subscription);
  const needsReview = needsTeacherReview(access, subscription, data?.user?.status || user?.status);
  const planDetails = isFreeGrant ? { label: "Admin-approved teacher access", price: "₦0", period: "No payment required" } : getPlanDetails(subscription?.plan || userSub?.plan);
  const startedAt = isFreeGrant ? access?.grantedAt || subscription?.startDate : subscription?.startDate;

  const handleCancellation = async () => {
    if (cancelling) return;
    setCancelling(true); setCancellationMessage("");
    try {
      const result = await axiosSecure.post("/subscriptions/cancel");
      setCancellationMessage(result.data?.message || "Cancellation request recorded. Please check separate provider billing with support.");
      setShowCancelConfirmation(false);
      await refetch();
    } catch (error) {
      setCancellationMessage(error?.response?.data?.message || "We could not confirm the request. Refresh and retry, or contact support. Your existing paid period is not shortened by this request.");
    } finally { setCancelling(false); }
  };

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

          {pendingReference && <div role="alert" className="mb-6 rounded-xl border border-amber-600 bg-amber-950/40 p-5 text-amber-100">
            <p>A previous subscription payment needs verification or support review. Please do not pay again.</p>
            <a className="mt-3 inline-block font-bold underline" href={`/dashboard/teacher/subscription/verify/${encodeURIComponent(pendingReference)}`}>Retry previous verification</a>
            <a className="ml-4 underline" href="/contact">Contact support</a>
          </div>}

          {isActive ? (
            <div className="bg-zinc-950 border border-green-700 rounded-2xl p-8">
              <div className="flex items-center gap-3 mb-6">
                <span className="w-3 h-3 bg-green-400 rounded-full animate-pulse"></span>
                <span className="text-green-400 font-bold text-lg">{isFreeGrant ? "Active teacher access" : "Active subscription"}</span>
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
                    {startedAt ? new Date(startedAt).toLocaleDateString() : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400 text-sm">Expires</p>
                  <p className="text-white">
                    {isFreeGrant ? "When approval is removed" : subscription?.endDate ? new Date(subscription.endDate).toLocaleDateString() : "—"}
                  </p>
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-zinc-800">
                <p className="text-gray-400 text-sm mb-1">
                  Your {isFreeGrant ? "teacher access" : "subscription"} gives you full access to the teacher platform including course creation, student management, and earnings.
                </p>
                <p className="text-emerald-400 text-sm font-semibold mb-4">
                  ✓ Unlimited chat and voice notes included, with free voice and video calls — no separate chat pack needed. {isFreeGrant ? "Your administrator granted this access until approval is removed." : `Access is valid through ${new Date(subscription.endDate).toLocaleDateString()}.`}
                </p>
                <div className="flex flex-wrap gap-3">
                  <a
                    href="/dashboard/courses"
                    className="inline-block bg-yellow-400 text-black px-6 py-3 rounded-lg font-bold hover:bg-yellow-500 transition"
                  >
                    Go to Teacher Dashboard
                  </a>
                  {!isFreeGrant && <p className="w-full text-sm text-zinc-400">
                    {subscription?.cancelAtPeriodEnd
                      ? "Your cancellation request is recorded; access remains active until the paid end date. This app does not cancel separate payment-provider recurring billing. Contact support to confirm or cancel it."
                      : subscription?.autoRenew || subscription?.providerBillingReviewRequired
                        ? "This older plan is marked for automatic renewal. Its payment-provider billing status has not been confirmed; contact support before assuming billing has stopped."
                        : "The app does not automatically renew this plan. Return here to renew manually after it expires. If you previously set up recurring billing with the payment provider, contact support to confirm its status."}
                  </p>}
                  {!isFreeGrant && !subscription?.cancelAtPeriodEnd && !showCancelConfirmation && <button type="button" onClick={() => setShowCancelConfirmation(true)} className="rounded-lg border border-zinc-600 px-5 py-2 text-sm font-semibold text-white hover:bg-zinc-800">Record cancellation request</button>}
                </div>
                {!isFreeGrant && showCancelConfirmation && <div className="mt-5 rounded-lg border border-amber-700 bg-amber-950/30 p-4 text-sm text-amber-100">
                  <p>Paid access stays available until the current end date. This only records your request in the app; it does not stop separate provider-side recurring charges or issue a refund. Contact support to check or cancel provider billing.</p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button type="button" onClick={handleCancellation} disabled={cancelling} className="rounded-lg bg-amber-400 px-4 py-2 font-bold text-black disabled:opacity-50">{cancelling ? "Recording…" : "Confirm cancellation request"}</button>
                    <button type="button" onClick={() => setShowCancelConfirmation(false)} disabled={cancelling} className="rounded-lg border border-zinc-600 px-4 py-2 font-semibold text-white disabled:opacity-50">Keep subscription</button>
                  </div>
                </div>}
                {cancellationMessage && <p role="status" className="mt-4 text-sm text-amber-200">{cancellationMessage} <a href="/contact" className="underline">Contact support</a></p>}
              </div>
            </div>
          ) : (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-8 text-center">
              <div className="text-5xl mb-4">📋</div>
              <h3 className="text-2xl font-bold text-white mb-2">{needsReview ? "Teacher access needs review" : "No Active Subscription"}</h3>
              <p className="text-gray-400 mb-6">
                {pendingReference ? "Retry the previous verification above or contact support before making another payment." : needsReview ? "Please contact the administrator before paying again." : "If an administrator approved you as a teacher, ask them to restore your free access before paying. Otherwise, renew or choose a subscription to access the teacher platform."}
              </p>
              {!needsReview && !pendingReference && subscription?.plan && <button
                type="button" onClick={handleRenew} disabled={renewing}
                className="mr-3 inline-block rounded-lg bg-yellow-400 px-6 py-3 font-bold text-black transition hover:bg-yellow-500 disabled:opacity-50"
              >{renewing ? "Starting renewal…" : "Renew previous plan"}</button>}
              {!pendingReference && <a
                href={needsReview ? "/contact" : "/become-teacher"}
                className="inline-block bg-yellow-400 text-black px-6 py-3 rounded-lg font-bold hover:bg-yellow-500 transition"
              >
                {needsReview ? "Contact support" : "Choose a Plan"}
              </a>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
