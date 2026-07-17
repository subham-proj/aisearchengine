import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** One shimmering block that matches the moving-sheen skeleton style. */
function Shimmer({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "shimmer relative overflow-hidden rounded-md bg-muted",
        className,
      )}
    />
  );
}

/** Loading placeholder shaped like a ProductCard, shown while a search runs. */
export function ProductCardSkeleton() {
  return (
    <Card className="h-full gap-0 overflow-hidden py-0">
      <Shimmer className="aspect-[4/3] w-full rounded-none" />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Shimmer className="h-4 w-3/4" />
        <Shimmer className="h-3.5 w-full" />
        <Shimmer className="h-3.5 w-5/6" />
        <div className="mt-auto flex items-center justify-between pt-3">
          <Shimmer className="h-6 w-20" />
          <Shimmer className="h-6 w-16 rounded-full" />
        </div>
      </div>
    </Card>
  );
}
