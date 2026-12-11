export default function StoreNavigationButton({ onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex min-h-11 items-center rounded-xl border border-[#a94444] bg-white px-4 py-2 text-sm font-semibold text-[#a94444] hover:bg-[#fff1ef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#bf4f4f]"
    >
      {children}
    </button>
  );
}
