import { Btn, Panel } from "@/client/components/optic";
import type { CatalogTopUp } from "@/shared/plan-catalog-schema";

export function TopUpPacksEditor({
  topups,
  onAdd,
  onRemove,
  onUpdate,
}: {
  topups: CatalogTopUp[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onUpdate: (index: number, patch: Partial<CatalogTopUp>) => void;
}) {
  return (
    <Panel className="space-y-3 p-4">
      <div className="flex items-center justify-between">
        <div className="text-xs font-semibold text-foreground">
          One-off Naira Credit Top-Up Packs
        </div>
        <Btn size="sm" variant="secondary" onClick={onAdd}>
          + Add Top-Up Pack
        </Btn>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {topups.map((pack, index) => (
          <div
            key={`${pack.id}-${index}`}
            className="space-y-2 rounded-md border border-border/70 p-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <code className="text-[11px] text-muted-foreground">
                {pack.id}
              </code>
              <button
                type="button"
                className="text-[11px] text-destructive hover:underline"
                onClick={() => onRemove(index)}
              >
                Remove
              </button>
            </div>
            <label className="flex flex-col gap-0.5 text-[11px]">
              <span className="text-muted-foreground">Price (₦)</span>
              <input
                type="number"
                min={1000}
                step={500}
                value={pack.priceNgn}
                onChange={(e) =>
                  onUpdate(index, {
                    priceNgn: Math.max(
                      1000,
                      Math.floor(Number(e.target.value) || 1000),
                    ),
                  })
                }
                className="h-7 rounded border border-border bg-background px-2 text-xs tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-0.5 text-[11px]">
              <span className="text-muted-foreground">Credits</span>
              <input
                type="number"
                min={100}
                step={500}
                value={pack.credits}
                onChange={(e) =>
                  onUpdate(index, {
                    credits: Math.max(
                      100,
                      Math.floor(Number(e.target.value) || 100),
                    ),
                  })
                }
                className="h-7 rounded border border-border bg-background px-2 text-xs tabular-nums"
              />
            </label>
          </div>
        ))}
      </div>
    </Panel>
  );
}
