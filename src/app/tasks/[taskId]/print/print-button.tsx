"use client";

export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="rounded-xl bg-[#800020] px-4 py-2 text-sm font-semibold text-white hover:bg-[#660019]"
    >
      طباعة / حفظ PDF
    </button>
  );
}
