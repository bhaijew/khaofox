"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { ProductVariantOption } from "@/lib/restaurants";

interface ProductVariantsEditorProps {
  value: ProductVariantOption[];
  onChange: (next: ProductVariantOption[]) => void;
}

const PRESETS: Array<{ label: string; items: ProductVariantOption[] }> = [
  {
    label: "Pizza (S / M / L)",
    items: [
      { name: "Small", pricePkr: 650 },
      { name: "Medium", pricePkr: 1050 },
      { name: "Large", pricePkr: 1450 },
    ],
  },
  {
    label: "Karahi (Half / Full)",
    items: [
      { name: "Half", pricePkr: 1200 },
      { name: "Full", pricePkr: 2200 },
    ],
  },
  {
    label: "Biryani (Single / Double)",
    items: [
      { name: "Single", pricePkr: 350 },
      { name: "Double", pricePkr: 650 },
    ],
  },
];

export function ProductVariantsEditor({
  value,
  onChange,
}: ProductVariantsEditorProps) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");

  function addVariant() {
    const clean = name.trim();
    const num = Math.max(0, Math.round(Number(price) || 0));
    if (!clean) return;
    if (value.some((v) => v.name.toLowerCase() === clean.toLowerCase())) return;
    onChange([...value, { name: clean.slice(0, 50), pricePkr: num }]);
    setName("");
    setPrice("");
  }

  function updateVariantPrice(idx: number, nextPrice: number) {
    const copy = [...value];
    copy[idx] = { ...copy[idx], pricePkr: Math.max(0, Math.round(nextPrice || 0)) };
    onChange(copy);
  }

  function removeVariant(idx: number) {
    onChange(value.filter((_, i) => i !== idx));
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-[5px] border border-zinc-200 bg-zinc-50/70 p-3 sm:p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-extrabold text-zinc-900">
            Sizes / Variants (Optional — e.g. Small / Medium / Large, Half / Full)
          </p>
          <p className="text-[11px] text-zinc-500">
            If added, customers MUST pick a size before ordering, and each size uses its own PKR price.
          </p>
        </div>
        <div className="flex flex-wrap gap-1">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => onChange(preset.items)}
              className="rounded border border-rose-200 bg-white px-2 py-0.5 text-[10px] font-bold text-[#E4002B] hover:bg-rose-50"
            >
              + {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)_5rem_auto] gap-1.5 sm:grid-cols-[minmax(0,1fr)_6rem_auto]">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addVariant();
            }
          }}
          placeholder="Size (e.g. Small, Half)"
          className="min-w-0 w-full rounded-[5px] border border-zinc-200 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-[#E4002B]"
        />
        <input
          type="number"
          min={0}
          max={100000}
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addVariant();
            }
          }}
          placeholder="Rs."
          className="min-w-0 w-full rounded-[5px] border border-zinc-200 bg-white px-2 py-1.5 text-xs outline-none focus:border-[#E4002B]"
        />
        <button
          type="button"
          onClick={addVariant}
          className="inline-flex shrink-0 items-center gap-1 rounded-[5px] bg-zinc-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 sm:px-3"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </div>

      {value.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          {value.map((variant, idx) => (
            <div
              key={`${variant.name}-${idx}`}
              className="flex items-center justify-between gap-2 rounded-[5px] border border-zinc-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <span className="font-bold text-zinc-900">{variant.name}</span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-zinc-500">Rs.</span>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={variant.pricePkr}
                  onChange={(e) => updateVariantPrice(idx, Number(e.target.value))}
                  className="w-20 rounded border border-zinc-200 px-2 py-0.5 text-xs font-semibold outline-none focus:border-[#E4002B]"
                />
                <button
                  type="button"
                  onClick={() => removeVariant(idx)}
                  aria-label={`Remove ${variant.name}`}
                  className="rounded p-0.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
