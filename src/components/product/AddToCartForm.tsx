"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Product, StockStatus } from "@/lib/types";
import { useCart } from "@/lib/cart-context";
import { useToast } from "@/components/ui/ToastProvider";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { Button, LinkButton } from "@/components/ui/Button";

export function AddToCartForm({ product }: { product: Product }) {
  const router = useRouter();
  const { addItem } = useCart();
  const toast = useToast();
  const [size, setSize] = useState(product.sizes?.[0]);
  const [color, setColor] = useState(product.colors?.[0]);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const hasSizes = (product.sizes?.length ?? 0) > 0;
  const hasColors = (product.colors?.length ?? 0) > 0;
  const hasVariantAxes = hasSizes || hasColors;
  const variants = product.variants ?? [];

  function variantStatus(variantSize?: string, variantColor?: string): StockStatus {
    const match = variants.find((v) => v.size === variantSize && v.color === variantColor);
    return match?.stockStatus ?? "inStock";
  }

  const selectedVariantStatus = hasVariantAxes
    ? variantStatus(hasSizes ? size : undefined, hasColors ? color : undefined)
    : null;
  const selectionBlocked = selectedVariantStatus === "outOfStock";

  const outOfStock = hasVariantAxes ? selectionBlocked : product.stockStatus === "outOfStock";

  function handleAddToCart() {
    addItem({ slug: product.slug, size, color, quantity });
    setJustAdded(true);
    toast.success(`Added ${product.name} to your cart.`);
  }

  return (
    <div className="flex flex-col gap-5">
      {product.sizes && (
        <div>
          <p className="text-sm font-medium text-foreground">Size</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {product.sizes.map((option) => {
              const unavailable = variantStatus(option, hasColors ? color : undefined) === "outOfStock";
              return (
                <button
                  key={option}
                  type="button"
                  disabled={unavailable}
                  onClick={() => {
                    setSize(option);
                    setJustAdded(false);
                  }}
                  className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                    unavailable
                      ? "cursor-not-allowed border-border-subtle text-foreground/40 line-through"
                      : option === size
                        ? "border-primary bg-primary text-white"
                        : "border-border-subtle text-foreground/80 hover:border-primary"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {product.colors && (
        <div>
          <p className="text-sm font-medium text-foreground">Color</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {product.colors.map((option) => {
              const unavailable = !hasSizes && variantStatus(undefined, option) === "outOfStock";
              return (
                <button
                  key={option}
                  type="button"
                  disabled={unavailable}
                  onClick={() => {
                    setColor(option);
                    setJustAdded(false);
                  }}
                  className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors ${
                    unavailable
                      ? "cursor-not-allowed border-border-subtle text-foreground/40 line-through"
                      : option === color
                        ? "border-primary bg-primary text-white"
                        : "border-border-subtle text-foreground/80 hover:border-primary"
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {selectionBlocked && (
        <p className="text-sm text-red-600">
          Out of stock in {color ?? size} — try another color or size
        </p>
      )}

      <div>
        <p className="text-sm font-medium text-foreground">Quantity</p>
        <div className="mt-2">
          <QuantityStepper quantity={quantity} onChange={setQuantity} />
        </div>
      </div>

      {outOfStock ? (
        <Button disabled className="opacity-50">
          Out of Stock
        </Button>
      ) : justAdded ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => setJustAdded(false)} className="flex-1">
            Added — Add More
          </Button>
          <LinkButton href="/cart" className="flex-1">
            View Cart
          </LinkButton>
          <Button onClick={() => router.push("/checkout")} className="flex-1">
            Checkout
          </Button>
        </div>
      ) : (
        <Button onClick={handleAddToCart}>Add to Cart</Button>
      )}
    </div>
  );
}
