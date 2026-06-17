"use client";

export default function StudentError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  console.error("Student page error:", error);
  return (
    <div className="flex h-screen items-center justify-center">
      <div className="text-center max-w-md p-8">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Terjadi Kesalahan</h2>
        <p className="text-sm text-gray-500 mb-2">{error.message}</p>
        {error.digest && <p className="text-xs text-gray-400 mb-4">Digest: {error.digest}</p>}
        <pre className="text-xs text-left bg-gray-100 p-4 rounded-lg overflow-auto max-h-48 mb-4">
          {error.stack}
        </pre>
        <button
          onClick={reset}
          className="px-4 py-2 bg-aws-orange text-white rounded-lg hover:bg-aws-orange-dark transition-colors text-sm"
        >
          Coba Lagi
        </button>
      </div>
    </div>
  );
}
