export function CircleLoader() {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-white"
      role="status"
      aria-label="Loading"
    >
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-zinc-200 border-t-[#E4002B]" />
    </div>
  );
}
