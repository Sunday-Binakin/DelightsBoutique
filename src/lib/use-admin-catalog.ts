"use client";

import { useMutation, useQueries, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  createProduct,
  updateProduct,
  deleteProduct as deleteProductApi,
  getProducts,
  getPendingProductImages,
  fromProduct,
} from "@/lib/api/products";
import {
  createCategory,
  updateCategory,
  deleteCategory as deleteCategoryApi,
  fromCategory,
} from "@/lib/api/categories";
import type { Product, Category } from "@/lib/types";
import type { Paginated, ProductDto } from "@/lib/api/types";

function invalidateCatalog(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ["products"] });
  queryClient.invalidateQueries({ queryKey: ["categories"] });
  // The paginated list above is a different cache entry from a single product's own
  // ["product", slug] query (used by the edit form, cart, checkout, and wishlist) —
  // without this, any of those keeps serving a product's pre-edit data indefinitely,
  // since nothing else ever re-triggers that specific query.
  queryClient.invalidateQueries({ queryKey: ["product"] });
}

export function useSaveProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ product, isEditing }: { product: Product; isEditing: boolean }) =>
      isEditing
        ? updateProduct(product.slug, fromProduct(product))
        : createProduct(fromProduct(product)),
    onSuccess: () => invalidateCatalog(queryClient),
  });
}

export function useDeleteProduct() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (slug: string) => deleteProductApi(slug),
    onMutate: async (slug) => {
      await queryClient.cancelQueries({ queryKey: ["products"] });
      const lists = queryClient.getQueriesData<Paginated<ProductDto>>({ queryKey: ["products"] });
      queryClient.setQueriesData<Paginated<ProductDto>>({ queryKey: ["products"] }, (old) =>
        old && {
          ...old,
          data: old.data.filter((p) => p.slug !== slug),
          total: old.data.some((p) => p.slug === slug) ? old.total - 1 : old.total,
        },
      );
      return { lists };
    },
    onError: (_err, _slug, context) => {
      context?.lists.forEach(([key, data]) => queryClient.setQueryData(key, data));
    },
    onSettled: (_data, _error, slug) => {
      invalidateCatalog(queryClient);
      // A deleted product's own detail query shouldn't just refetch (that would only
      // turn into a 404) — drop it outright so nothing can read it as cached data again.
      queryClient.removeQueries({ queryKey: ["product", slug] });
    },
  });
}

export function useSaveCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ category, isEditing }: { category: Category; isEditing: boolean }) =>
      isEditing
        ? updateCategory(category.slug, fromCategory(category))
        : createCategory(fromCategory(category)),
    onSuccess: () => invalidateCatalog(queryClient),
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (slug: string) => deleteCategoryApi(slug),
    onSuccess: () => invalidateCatalog(queryClient),
  });
}

/** How many products fall under each category — one cheap `limit=1` request per
 * slug, reading just the paginated envelope's `total`. Used for the admin sidebar. */
export function useCategoryProductCounts(categorySlugs: string[]) {
  const results = useQueries({
    queries: categorySlugs.map((slug) => ({
      queryKey: ["products", { category: slug, limit: 1 }],
      queryFn: () => getProducts({ category: slug, limit: 1 }),
    })),
  });

  const countBySlug = new Map<string, number>();
  results.forEach((result, index) => {
    if (result.data) countBySlug.set(categorySlugs[index], result.data.total);
  });
  return countBySlug;
}

export function useTotalProductCount() {
  const query = useQuery({
    queryKey: ["products", { limit: 1 }],
    queryFn: () => getProducts({ limit: 1 }),
  });
  return { total: query.data?.total ?? 0, isLoading: query.isLoading, isError: query.isError };
}

/** Slugs still waiting on a bulk-CSV-named photo, for the products list's "Missing
 * photo" badge — a lookup set, not the full filename detail shown in the bulk-upload
 * page itself. */
export function usePendingProductImageSlugs(): Set<string> {
  const query = useQuery({
    queryKey: ["pending-product-images"],
    queryFn: getPendingProductImages,
  });
  return new Set(query.data?.map((p) => p.slug));
}
