import { apiFetch } from "./client";
import type {
  BulkImageMatchResult,
  BulkUploadResult,
  CreateProductBody,
  Paginated,
  PendingProductImages,
  ProductDto,
  UpdateProductBody,
} from "./types";
import type { Product } from "@/lib/types";

export interface ProductListParams {
  category?: string;
  search?: string;
  badge?: "new" | "bestSeller";
  sort?: "newest" | "price-asc" | "price-desc" | "rating";
  minPrice?: number;
  maxPrice?: number;
  size?: string[];
  color?: string[];
  page?: number;
  limit?: number;
}

export function getProducts(params: ProductListParams = {}): Promise<Paginated<ProductDto>> {
  return apiFetch<Paginated<ProductDto>>("/api/products", { query: { ...params } });
}

export interface ProductFacetScope {
  category?: string;
  search?: string;
  badge?: "new" | "bestSeller";
  minPrice?: number;
  maxPrice?: number;
}

export interface ProductFacets {
  sizes: string[];
  colors: string[];
}

export function getProductFacets(scope: ProductFacetScope): Promise<ProductFacets> {
  return apiFetch<ProductFacets>("/api/products/facets", { query: { ...scope } });
}

export function getProductBySlug(slug: string): Promise<ProductDto> {
  return apiFetch<ProductDto>(`/api/products/${encodeURIComponent(slug)}`);
}

export function createProduct(body: CreateProductBody): Promise<ProductDto> {
  return apiFetch<ProductDto>("/api/admin/products", { method: "POST", body });
}

export function updateProduct(slug: string, body: UpdateProductBody): Promise<ProductDto> {
  return apiFetch<ProductDto>(`/api/admin/products/${encodeURIComponent(slug)}`, {
    method: "PATCH",
    body,
  });
}

export function deleteProduct(slug: string): Promise<void> {
  return apiFetch<void>(`/api/admin/products/${encodeURIComponent(slug)}`, { method: "DELETE" });
}

export function bulkUploadProducts(file: File): Promise<BulkUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  return apiFetch<BulkUploadResult>("/api/admin/products/bulk-upload", { method: "POST", formData });
}

/** Matches a batch of photos against every product still waiting on filenames named in
 * its bulk-CSV "images" column — the second step of a bulk upload, run after the CSV
 * itself has already created the products. */
export function bulkMatchProductImages(files: File[]): Promise<BulkImageMatchResult> {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  return apiFetch<BulkImageMatchResult>("/api/admin/products/bulk-images", { method: "POST", formData });
}

/** Every product still waiting on at least one bulk-CSV-named photo — drives the
 * "Missing photo" badge on the admin products list, not just the bulk-upload page's
 * own in-session results. */
export function getPendingProductImages(): Promise<PendingProductImages[]> {
  return apiFetch<PendingProductImages[]>("/api/admin/products/pending-images");
}

/** Builds the admin create/update payload from the app's Product shape. */
export function fromProduct(product: Product): CreateProductBody {
  return {
    slug: product.slug,
    name: product.name,
    categorySlug: product.categorySlug,
    description: product.description,
    retailPrice: product.retailPrice,
    wholesalePrice: product.wholesalePrice ?? null,
    wholesaleMoq: product.wholesaleMoq ?? null,
    compareAtPrice: product.compareAtPrice ?? null,
    rating: product.rating,
    reviewCount: product.reviewCount,
    tone: product.tone,
    badge: product.badge ?? null,
    stockStatus: product.stockStatus,
    sizes: product.sizes ?? [],
    colors: product.colors ?? [],
    imageUrls: product.imageUrls ?? [],
    variants: product.variants?.map((v) => ({
      size: v.size ?? null,
      color: v.color ?? null,
      stockStatus: v.stockStatus,
    })),
  };
}

/** Adapts the backend's nullable DTO fields to the app's Product type (optional, never null). */
export function toProduct(dto: ProductDto): Product {
  return {
    slug: dto.slug,
    name: dto.name,
    category: dto.category,
    categorySlug: dto.categorySlug,
    description: dto.description,
    retailPrice: dto.retailPrice,
    wholesalePrice: dto.wholesalePrice ?? undefined,
    wholesaleMoq: dto.wholesaleMoq ?? undefined,
    compareAtPrice: dto.compareAtPrice ?? undefined,
    rating: dto.rating,
    reviewCount: dto.reviewCount,
    tone: dto.tone,
    badge: dto.badge ?? undefined,
    stockStatus: dto.stockStatus,
    sizes: dto.sizes.length ? dto.sizes : undefined,
    colors: dto.colors.length ? dto.colors : undefined,
    imageUrls: dto.imageUrls.length ? dto.imageUrls : undefined,
    variants: dto.variants.length
      ? dto.variants.map((v) => ({ size: v.size ?? undefined, color: v.color ?? undefined, stockStatus: v.stockStatus }))
      : undefined,
  };
}
