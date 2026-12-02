import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "react-toastify";
import LoaderSpinner from "../../components/common/LoaderSpinner";
import useAuth from "../../hooks/useAuth";
import useAxiosSecure from "../../hooks/useAxiosSecure";
import { academyEmailHref, academyWhatsAppHref } from "../../utils/academyContactLinks";

export default function Certificate() {
  const { courseId } = useParams();
  const { user } = useAuth();
  const axiosSecure = useAxiosSecure();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const certRef = useRef();
  const autoImageAttempts = useRef(new Set());
  const [searchParams, setSearchParams] = useSearchParams();
  const paystackReference = searchParams.get("reference");

  const { data: courseData, isLoading: courseLoading } = useQuery({
    queryKey: ["course", courseId],
    queryFn: async () => {
      const res = await axiosSecure.get(`/courses/${courseId}`);
      return res.data;
    },
  });

  const { data: progressData, isLoading: progressLoading } = useQuery({
    queryKey: ["progress", courseId, user?.email],
    queryFn: async () => {
      const res = await axiosSecure.get(`/lessons/progress/${courseId}/${user?.email}`);
      return res.data;
    },
    enabled: !!user?.email,
  });

  const { data: certData, isLoading: certLoading } = useQuery({
    queryKey: ["certificate", courseId, user?.email],
    queryFn: async () => {
      const res = await axiosSecure.get(`/certificates/status/${courseId}/${user?.email}`);
      return res.data;
    },
    enabled: !!user?.email,
  });

  // Exam attempts also gate the certificate flow: passing the final exam
  // unlocks the request even if lesson-checkpoint progress lags (e.g.
  // document-only courses such as HTML handbooks have no checkpoints).
  const { data: attemptsData, isLoading: attemptsLoading, isError: attemptsError } = useQuery({
    queryKey: ["cert-attempts", courseId, user?.email],
    queryFn: async () => {
      const res = await axiosSecure.get(
        `/exam/attempts/${courseId}/${user?.email}`
      );
      return res.data;
    },
    enabled: !!user?.email,
  });
  const attempts = attemptsData?.attempts || [];

  const paystackInitMutation = useMutation({
    mutationFn: async () => {
      const res = await axiosSecure.post("/certificates/paystack/initialize", {
        studentEmail: user?.email,
        studentName: user?.displayName || user?.email?.split("@")[0],
        courseId,
        courseName: courseData?.course?.title,
        callbackUrl: `${window.location.origin}/dashboard/certificate/${courseId}`,
      }, { timeout: 90000 });
      return res.data;
    },
    onSuccess: (data) => {
      if (data?.authorizationUrl) {
        window.location.href = data.authorizationUrl;
      } else if (data?.alreadyApproved) {
        toast.success("Certificate already approved!");
        queryClient.invalidateQueries({ queryKey: ["certificate", courseId, user?.email] });
      } else {
        toast.error(data?.message || "Could not start payment.");
      }
    },
    onError: (error) => {
      const message = error?.response?.data?.message || (
        error?.code === "ECONNABORTED"
          ? "The payment service took too long to respond. No payment was taken. Please wait briefly and try again."
          : "Could not start payment. Please try again."
      );
      toast.error(message);
    },
  });

  const paystackVerifyMutation = useMutation({
    mutationFn: async (reference) => {
      const res = await axiosSecure.get(`/certificates/paystack/verify/${encodeURIComponent(reference)}`, { skipAuthRedirect: true, timeout: 90000 });
      return res.data;
    },
    onSuccess: async (data) => {
      if (!data?.success) {
        toast.error(data?.message || "Verification is not complete. Do not pay again; contact support.");
        return;
      }
      toast.success("Payment verified! Your certificate is ready.");
      await queryClient.invalidateQueries({ queryKey: ["certificate", courseId, user?.email] });
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("reference");
      nextParams.delete("trxref");
      setSearchParams(nextParams, { replace: true });
    },
    onError: (error) => {
      toast.error(error?.response?.data?.message || "Verification is not complete. Do not pay again; retry or contact support.");
    },
  });

  const {
    mutate: generateCertImage,
    isPending: isGeneratingCertificateImage,
    isError: certificateImageGenerationFailed,
  } = useMutation({
    mutationFn: async (certificateId) => {
      if (!certificateId) throw new Error("Certificate is not available yet");
      const res = await axiosSecure.get(`/certificates/${certificateId}/generate-image`);
      return res.data;
    },
    onSuccess: () => {
      toast.success("Certificate generated!");
      queryClient.invalidateQueries({ queryKey: ["certificate", courseId, user?.email] });
    },
    onError: () => {
      toast.error("Certificate image generation did not complete. You can retry here.");
    },
  });

  const approvedCertificate = certData?.certificate;
  useEffect(() => {
    const certificateId = String(approvedCertificate?._id || "");
    if (approvedCertificate?.paymentStatus !== "approved" || !approvedCertificate?.isVerified ||
        approvedCertificate?.certificateImage || !certificateId || isGeneratingCertificateImage ||
        autoImageAttempts.current.has(certificateId)) return;
    autoImageAttempts.current.add(certificateId);
    generateCertImage(certificateId);
  }, [approvedCertificate, isGeneratingCertificateImage, generateCertImage]);

  useEffect(() => {
    if (paystackReference && user?.email && !paystackVerifyMutation.isPending && !paystackVerifyMutation.isSuccess && !paystackVerifyMutation.isError) {
      paystackVerifyMutation.mutate(paystackReference);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paystackReference, user?.email]);

  if (courseLoading || progressLoading || certLoading || attemptsLoading || (paystackReference && paystackVerifyMutation.isPending)) {
    return <LoaderSpinner />;
  }

  // Never discard a failed payment reference or invite a second payment.
  if (paystackReference) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-amber-700 bg-zinc-950 p-8 text-center">
          <h1 className="text-2xl font-bold text-amber-400">Payment verification pending</h1>
          <p className="mt-4 text-gray-300">If you were charged, do not pay again. Sign in with the account used for payment and retry, or contact support.</p>
          <p className="mt-4 break-all text-sm text-gray-400">Reference: <span className="font-mono text-white">{paystackReference}</span></p>
          {paystackVerifyMutation.isError && <p className="mt-3 text-sm text-amber-300">{paystackVerifyMutation.error?.response?.data?.message || "We could not verify this payment yet."}</p>}
          <button disabled={!user?.email || paystackVerifyMutation.isPending} onClick={() => paystackVerifyMutation.mutate(paystackReference)} className="mt-6 rounded-lg bg-yellow-400 px-6 py-3 font-bold text-black disabled:opacity-50">Retry verification</button>
          <p className="mt-4 text-sm"><a className="text-green-400 underline" href={academyWhatsAppHref("certificate or payment support")} target="_blank" rel="noreferrer">Contact support on WhatsApp</a></p>
        </div>
      </div>
    );
  }

  const courseName = courseData?.course?.title || "Digital Skills Course";
  const certificate = certData?.certificate;
  const alreadyPassedExam = attempts.some((a) => a.passed);

  // Not completed yet — lessons-complete OR exam-passed both unlock the flow
  // (the exam pass is authoritative for document-only courses such as HTML
  // handbooks, which have no per-lesson checkpoints).
  const showNotCompleted =
    (!progressData?.percentage || progressData?.percentage < 100) && !alreadyPassedExam;
  if (showNotCompleted) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-4 px-4">
        <div className="text-6xl">📚</div>
        <p className="text-white text-2xl font-bold">Course Not Completed Yet</p>
        <p className="text-gray-400 text-center">Complete all lessons to earn your certificate.</p>
        <div className="w-64 bg-zinc-800 rounded-full h-4 mt-2">
          <div className="bg-yellow-400 h-4 rounded-full transition-all" style={{ width: `${progressData?.percentage || 0}%` }} />
        </div>
        <p className="text-yellow-400 text-2xl font-bold">{progressData?.percentage || 0}% Complete</p>
        <button onClick={() => navigate(`/dashboard/learn/${courseId}`)} className="bg-yellow-400 text-black px-8 py-3 rounded-lg font-bold hover:bg-yellow-500">
          Continue Learning
        </button>
      </div>
    );
  }

  // Certificate approved — show the uploaded certificate image or placeholder
  if (certificate?.paymentStatus === "approved" && certificate?.isVerified) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center p-6">
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@400;600;700;800&family=Inter:wght@300;400;500;600;700&display=swap');
          @media print {
            body { background: white !important; }
            .print\\:hidden { display: none !important; }
            .cert-frame { box-shadow: none !important; border: 2px solid #e8d9b5 !important; }
          }
        `}</style>

        <div className="flex gap-4 mb-8 print:hidden">
          <button onClick={() => navigate(-1)} className="px-4 py-2 bg-zinc-800 border border-zinc-700 text-white rounded-lg hover:bg-zinc-700">
            Back
          </button>
          {certificate?.certificateImage && (
            <button onClick={() => window.print()} className="px-6 py-2 bg-yellow-400 text-black rounded-lg font-bold hover:bg-yellow-500">
              Download Certificate
            </button>
          )}
        </div>

        {certificate?.certificateImage ? (
          <div
            ref={certRef}
            className="cert-frame w-full max-w-3xl rounded-2xl shadow-2xl print:shadow-none overflow-hidden"
            style={{ background: "#fdfaf2", border: "3px solid #e8d9b5", padding: "12px" }}
          >
            <div className="relative rounded-xl overflow-hidden bg-white">
              <img
                src={certificate.certificateImage}
                alt="Your Certificate"
                className="w-full h-auto object-contain"
                onError={(e) => {
                  e.target.style.display = "none";
                  e.target.nextSibling.style.display = "flex";
                }}
              />
              <div
                className="hidden items-center justify-center p-12 text-center"
                style={{ display: "none" }}
              >
                <p className="text-gray-500 text-lg">Unable to load certificate image. Please contact support.</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-lg w-full bg-zinc-950 border border-zinc-800 rounded-2xl p-8 text-center">
            <div className="text-6xl mb-4">🎓</div>
            <h2 className="text-white text-2xl font-bold mb-3" style={{ fontFamily: "'Playfair Display', serif" }}>
              Certificate Pending
            </h2>
            <p className="text-gray-400 mb-6">
              {certificateImageGenerationFailed
                ? "Your certificate image could not be prepared automatically. Retry generation below, or contact support if the issue continues."
                : "Your payment is verified. We are preparing your certificate automatically."}
            </p>
            <div className="bg-zinc-900 rounded-xl p-4 mb-6">
              <p className="text-gray-400 text-sm">Certificate ID</p>
              <p className="text-yellow-400 font-bold font-mono">{certificate.certificateId}</p>
            </div>
            <div className="flex flex-col gap-3">
              <button
                onClick={() => generateCertImage(certificate._id)}
                disabled={isGeneratingCertificateImage}
                className="bg-yellow-400 text-black px-6 py-3 rounded-lg font-bold hover:bg-yellow-500 disabled:opacity-50"
              >
                {isGeneratingCertificateImage ? "Generating..." : certificateImageGenerationFailed ? "Retry Certificate Generation" : "Generate Certificate Image"}
              </button>
              <p className="text-gray-500 text-sm">
                If you have any questions, contact us on{" "}
                <a href={academyWhatsAppHref("certificate or payment support")} className="text-green-400 underline">WhatsApp</a> or{" "}
                <a href={academyEmailHref("certificate or payment support")} className="text-yellow-400 underline">Email</a>.
              </p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Certificate payment requires a passed exam, not only completed lessons.
  if (attemptsError || !alreadyPassedExam) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center gap-4 px-4">
        <div className="text-6xl">📝</div>
        <p className="text-white text-2xl font-bold">{attemptsError ? "Could not confirm exam status" : "Pass the final exam first"}</p>
        <p className="text-gray-400 text-center">{attemptsError ? "Please refresh or contact support before making a payment." : "Pass your course exam to unlock certificate payment."}</p>
        <button onClick={() => navigate(`/dashboard/exam/${courseId}`)} className="bg-yellow-400 text-black px-8 py-3 rounded-lg font-bold hover:bg-yellow-500">Go to Final Exam</button>
      </div>
    );
  }

  // Course complete — show payment options. Passing the exam unlocks certificates
  // even if lesson checkpoints lag (document-only courses have no checkpoints).
  return (
    <div className="min-h-screen bg-black text-white py-10 px-4">
      <div className="max-w-2xl mx-auto">

        <div className="bg-green-950 border border-green-800 rounded-2xl p-6 text-center mb-8">
          <div className="text-5xl mb-3">🎉</div>
          <h2 className="text-2xl font-bold text-green-400">Congratulations!</h2>
          <p className="text-green-300 mt-2">You completed <strong>{courseName}</strong></p>
          <p className="text-gray-400 text-sm mt-1">Pay ₦10,000 to receive your verified certificate</p>
        </div>

        <div className="bg-yellow-400 text-black rounded-xl p-4 text-center mb-6">
          <p className="text-sm font-semibold">Amount to Pay</p>
          <p className="text-4xl font-bold">₦10,000</p>
          <p className="text-xs mt-1">Certificate issued with unique verification ID</p>
        </div>

        <div className="flex justify-center mb-6">
          <div className="group relative w-full max-w-sm" style={{ perspective: "1200px" }}>
            <div
              className="relative rounded-2xl border-2 border-yellow-400 bg-gradient-to-br from-yellow-50 to-white p-6 shadow-2xl transition-transform duration-500 ease-out cert-3d"
              style={{ transformStyle: "preserve-3d" }}
            >
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-widest text-yellow-600 mb-1">Certificate</p>
                <h3 className="text-2xl font-black text-black mb-1" style={{ fontFamily: "'Playfair Display', serif" }}>
                  Creators Hub Academy
                </h3>
                <p className="text-xs text-gray-500 mb-4">Verified Digital Skills Certificate</p>
                <div className="mx-auto w-16 h-16 rounded-full border-2 border-yellow-400 flex items-center justify-center text-3xl mb-3">
                  🎓
                </div>
                <p className="text-sm font-semibold text-gray-800">This certifies that</p>
                <p className="text-lg font-bold text-black mt-1">{user?.displayName || user?.email?.split("@")[0]}</p>
                <p className="text-sm text-gray-600 mt-2">has successfully completed the course</p>
                <p className="text-base font-bold text-yellow-700 mt-1">{courseName}</p>
                <div className="mt-4 flex items-center justify-center gap-2 text-xs text-gray-500">
                  <span className="font-mono bg-gray-100 px-2 py-1 rounded">ID: {certData?.certificate?.certificateId || "Pending"}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <button
          onClick={() => paystackInitMutation.mutate()}
          disabled={paystackInitMutation.isPending}
          className="w-full py-4 bg-green-500 text-white rounded-xl font-bold text-lg hover:bg-green-600 disabled:opacity-50 mb-3"
        >
          {paystackInitMutation.isPending ? "Connecting securely to Paystack..." : "💳 Pay ₦10,000 with Card (Instant)"}
        </button>
        <p className="text-gray-500 text-xs text-center mb-8">
          {paystackInitMutation.isPending
            ? "Please keep this page open while we connect. You will not be charged until you complete checkout on Paystack."
            : "Secure payment via Paystack. Your certificate unlocks immediately after payment."}
        </p>

        <div className="mt-6 text-center">
          <a href={academyWhatsAppHref("certificate or payment support")} target="_blank" rel="noreferrer" className="text-green-400 text-sm hover:underline">
            Need help? Contact us on WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}
