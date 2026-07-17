"use client";

import { useState } from "react";
import { ImageOff, Star } from "lucide-react";

import { Card } from "@/components/ui/card";
import type { ProductDocument } from "@/types/product";

const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

export function ProductCard({ product }: { product: ProductDocument }) {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(product.product_image) && !imageFailed;

  return (
    <Card className="group h-full gap-0 overflow-hidden py-0 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:ring-foreground/15">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-muted">
        {showImage ? (
          // Product image hosts are external and not configured for next/image;
          // a plain <img> with an onError fallback avoids optimization errors.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={product.product_image}
            alt={product.product_name}
            loading="lazy"
            className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="flex size-full items-center justify-center">
            <ImageOff className="size-9 text-muted-foreground/60" />
          </div>
        )}

        {/* Category chip floating over the image. */}
        <span className="absolute top-3 left-3 inline-flex items-center rounded-full border border-white/20 bg-black/55 px-2.5 py-0.5 text-xs font-medium text-white backdrop-blur-md">
          {product.product_category}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-1 font-medium leading-snug" title={product.product_name}>
          {product.product_name}
        </h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">
          {product.description}
        </p>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="text-lg font-semibold tracking-tight">
            {priceFormatter.format(product.price)}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-1 text-xs">
            <Star className="size-3.5 fill-amber-400 text-amber-400" />
            <span className="font-semibold">{product.avgrating.toFixed(1)}</span>
            <span className="text-muted-foreground">
              ({product.rating_count.toLocaleString("en-IN")})
            </span>
          </span>
        </div>
      </div>
    </Card>
  );
}
