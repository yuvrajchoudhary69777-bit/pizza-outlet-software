import { Camera, Pizza, Search } from "lucide-react";
import { useState } from "react";
import { photoUrl } from "../api";
import type { Category, MenuItem, MenuSize } from "../types";

type Props = {
  items: MenuItem[];
  categories: Category[];
  category: Category;
  size: MenuSize;
  sizes: MenuSize[];
  search: string;
  onCategoryChange: (value: Category) => void;
  onSizeChange: (value: MenuSize) => void;
  onSearchChange: (value: string) => void;
  onAdd: (item: MenuItem) => void;
  cartQty?: Record<string, number>;
};

export default function MenuGrid(props: Props) {
  const [photos, setPhotos] = useState(() => {
    try { return localStorage.getItem("pos-photos") !== "off"; } catch { return true; }
  });
  const anyPhoto = props.items.some(i => photoUrl(i));
  const showPhotos = photos && anyPhoto;
  function togglePhotos() {
    setPhotos(v => {
      try { localStorage.setItem("pos-photos", v ? "off" : "on"); } catch { /* ignore */ }
      return !v;
    });
  }
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 border-b border-neutral-800 p-4">
        <label className="relative block">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            value={props.search}
            onChange={e => props.onSearchChange(e.target.value)}
            onKeyDown={e => { if (e.key === "Escape") { props.onSearchChange(""); e.currentTarget.blur(); } }}
            id="menu-search"
            placeholder="Search menu (press / )"
            className="h-11 w-full rounded-xl border border-neutral-800 bg-neutral-900 pl-9 pr-3 outline-none focus:border-amber-500"
          />
        </label>
        {props.items.some(i => photoUrl(i)) && (
          <button type="button" onClick={togglePhotos} className="flex items-center gap-1.5 text-xs font-bold text-neutral-500 underline">
            <Camera size={14} /> {photos ? "Photo chhupao (tez billing)" : "Photo dikhao"}
          </button>
        )}

        <div className="flex flex-wrap gap-2">
          {props.categories.map(c => (
            <button
              key={c}
              onClick={() => props.onCategoryChange(c)}
              className={[
                "rounded-full px-5 py-2.5 text-sm font-bold",
                props.category === c ? "bg-amber-500 text-white" : "bg-neutral-900 text-neutral-300"
              ].join(" ")}
            >
              {c}
            </button>
          ))}
        </div>

        {props.sizes.length > 1 && !props.search.trim() && (
          <div className="flex gap-2">
            {props.sizes.map(s => (
              <button
                key={s}
                onClick={() => props.onSizeChange(s)}
                className={[
                  "rounded-lg px-3 py-1.5 text-xs font-bold",
                  props.size === s ? "bg-brand-gold text-black" : "bg-neutral-900 text-neutral-400"
                ].join(" ")}
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="pos-scrollbar min-h-0 flex-1 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {props.items.length === 0 && (
            <div className="col-span-full rounded-xl border border-dashed border-neutral-800 p-8 text-center text-sm text-neutral-500">
              Koi item nahi mila. Search ya category badal kar dekhein.
            </div>
          )}
          {props.items.map(item => (
            <button
              key={item.id}
              disabled={!item.is_available}
              onClick={() => props.onAdd(item)}
              className={[
                "relative overflow-hidden rounded-2xl border text-left active:scale-[0.98]", showPhotos ? "" : "min-h-32 p-4",
                props.cartQty?.[item.id] ? "border-amber-500 bg-amber-500/10" : "",
                item.is_available ? "border-neutral-800 bg-neutral-900 hover:border-amber-500" : "cursor-not-allowed border-neutral-900 bg-neutral-900/50 opacity-50"
              ].join(" ")}
            >
              {showPhotos && (
                photoUrl(item)
                  ? <img src={photoUrl(item) as string} alt="" loading="lazy" className="h-28 w-full object-cover" />
                  : <div className="grid h-28 w-full place-items-center bg-neutral-800/40 text-neutral-600"><Pizza size={32} /></div>
              )}
              {props.cartQty?.[item.id] ? (
                <span className="absolute right-3 top-3 grid h-7 min-w-7 place-items-center rounded-full bg-amber-500 px-1.5 text-sm font-black text-white">
                  {props.cartQty[item.id]}
                </span>
              ) : null}
              <div className={showPhotos ? "p-3" : ""}>
              <div className="text-xs uppercase text-neutral-500">{props.search.trim() ? item.category + (item.size !== "Standard" ? " · " + item.size : "") : item.size === "Standard" ? item.category : item.size}</div>
              <div className="mt-1 font-black">{item.name}</div>
              <div className="mt-3 text-lg font-black text-amber-400">₹{item.price}</div>
              {!item.is_available && <div className="mt-1 text-xs text-red-400">Out of stock</div>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
