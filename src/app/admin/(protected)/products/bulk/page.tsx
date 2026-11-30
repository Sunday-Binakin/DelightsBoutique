"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { bulkMatchProductImages, bulkUploadProducts } from "@/lib/api/products";
import { ApiError, describeApiError } from "@/lib/api/client";
import { useProductsBySlug } from "@/lib/use-products";
import { formatPrice } from "@/lib/format";
import type { BulkImageMatchResult, BulkUploadResult } from "@/lib/api/types";
import { useToast } from "@/components/ui/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Breadcrumb } from "@/components/admin/Breadcrumb";
import { ProductVisual } from "@/components/ui/ProductVisual";
import { StockBadge } from "@/components/ui/StockBadge";
import { CheckIcon } from "@/components/ui/icons";

const MAX_CSV_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_FILES = 200;
const COLUMNS =
  "slug, name, categorySlug, description, retailPrice, wholesalePrice, wholesaleMoq, compareAtPrice, tone, badge, stockStatus, sizes, colors, images";

type StepState = "upcoming" | "active" | "complete";

/** Same underline-tab visual as <Tabs>, but for a sequential progress indicator rather
 * than freely-switchable content — step 2 can't be clicked ahead of step 1, so these are
 * non-interactive and the current step is driven by upload progress, not a click handler. */
function StepTabs({ steps }: { steps: { label: string; state: StepState }[] }) {
  const completedCount = steps.filter((s) => s.state === "complete").length;
  const percent = Math.round((completedCount / steps.length) * 100);

  return (
    <div>
      <div className="flex items-center justify-between">
        <div role="tablist" className="flex gap-6">
          {steps.map((step, index) => (
            <span
              key={step.label}
              role="tab"
              aria-selected={step.state === "active"}
              aria-disabled={step.state === "upcoming"}
              className={`-mb-px flex items-center gap-1.5 border-b-2 px-1 pb-2 text-sm font-medium transition-colors ${
                step.state === "active"
                  ? "border-primary text-primary"
                  : step.state === "complete"
                    ? "border-transparent text-foreground"
                    : "border-transparent text-muted-foreground"
              }`}
            >
              {step.state === "complete" ? (
                <CheckIcon className="h-4 w-4 text-primary" />
              ) : (
                `${index + 1}.`
              )}
              {step.label}
            </span>
          ))}
        </div>
        <span className="pb-2 text-sm font-semibold text-foreground">{percent}%</span>
      </div>
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/** Every product created so far in this batch, read back live — same ProductVisual
 * component used everywhere else, so it shows the placeholder icon until Step 2
 * actually matches a photo, then the real photo, with no special-casing here. */
function BatchPreview({ slugs }: { slugs: string[] }) {
  const { bySlug } = useProductsBySlug(slugs);

  if (slugs.length === 0) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center rounded-xl border border-dashed border-border-subtle p-6 text-center">
        <p className="text-sm text-muted-foreground">Imported products will preview here.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {slugs.map((slug) => {
        const product = bySlug.get(slug);
        if (!product) return null;
        return (
          <Link
            key={slug}
            href={`/admin/products/${slug}/edit`}
            className="flex gap-3 rounded-xl border border-border-subtle p-3 transition-colors hover:border-primary"
          >
            <ProductVisual
              product={product}
              className="h-16 w-16 shrink-0 rounded-lg"
              iconClassName="h-1/2 w-1/2"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{product.name}</p>
              <p className="truncate text-xs text-muted-foreground">{product.category}</p>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {formatPrice(product.retailPrice)}
                </span>
                <StockBadge status={product.stockStatus} />
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export default function BulkProductUploadPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  // --- Step 1: CSV -----------------------------------------------------------------
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvClientError, setCsvClientError] = useState("");
  const upload = useMutation({
    mutationFn: (chosen: File) => bulkUploadProducts(chosen),
    onSuccess: (result: BulkUploadResult) => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["product"] });
      queryClient.invalidateQueries({ queryKey: ["pending-product-images"] });
      toast.success(`${result.successCount} product${result.successCount === 1 ? "" : "s"} imported.`);
    },
  });

  function handleCsvChange(chosen: File | undefined) {
    setCsvClientError("");
    upload.reset();
    if (!chosen) {
      setCsvFile(null);
      return;
    }
    if (chosen.size > MAX_CSV_BYTES) {
      setCsvFile(null);
      setCsvClientError("That file is over 2MB. Split it into smaller files.");
      return;
    }
    setCsvFile(chosen);
  }

  function handleCsvSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (csvFile) upload.mutate(csvFile);
  }

  const csvError =
    upload.error instanceof ApiError && upload.error.fields?.file
      ? upload.error.fields.file
      : describeApiError(upload.error, "Couldn't upload that file. Try again.");

  // --- Step 2: photos, matched by filename to whatever the CSV just created ---------
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoClientError, setPhotoClientError] = useState("");
  const matchImages = useMutation({
    mutationFn: (files: File[]) => bulkMatchProductImages(files),
    onSuccess: (result: BulkImageMatchResult) => {
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["product"] });
      queryClient.invalidateQueries({ queryKey: ["pending-product-images"] });
      toast.success(`${result.matched.length} photo${result.matched.length === 1 ? "" : "s"} matched.`);
    },
  });

  function handlePhotosChange(chosen: FileList | null) {
    setPhotoClientError("");
    matchImages.reset();
    if (!chosen || chosen.length === 0) {
      setPhotoFiles([]);
      return;
    }
    if (chosen.length > MAX_IMAGE_FILES) {
      setPhotoFiles([]);
      setPhotoClientError(`That's ${chosen.length} photos; the limit is ${MAX_IMAGE_FILES} per batch.`);
      return;
    }
    setPhotoFiles(Array.from(chosen));
  }

  // Remounts the file input after every submission (changing its key) — reselecting the
  // exact same files on a retry doesn't reliably refire a plain <input>'s change event in
  // every browser, so a fresh element guarantees the next pick is treated as genuinely new.
  const [photoInputKey, setPhotoInputKey] = useState(0);

  function handlePhotosSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (photoFiles.length === 0) return;
    matchImages.mutate(photoFiles);
    setPhotoFiles([]);
    setPhotoInputKey((k) => k + 1);
  }

  const photoError =
    matchImages.error instanceof ApiError && matchImages.error.fields?.files
      ? matchImages.error.fields.files
      : describeApiError(matchImages.error, "Couldn't upload those photos. Try again.");

  // Explicit "I'm done with this batch" — not inferred from the last mutation succeeding,
  // since the admin may upload several photo batches (or none at all) before moving on.
  const [finished, setFinished] = useState(false);

  function handleFinish() {
    setFinished(true);
    router.push("/admin/products");
  }

  const createdSlugs = (upload.data?.rows ?? [])
    .filter((row): row is typeof row & { slug: string } => row.success && row.slug !== null)
    .map((row) => row.slug);

  return (
    <div>
      <Breadcrumb
        items={[
          { label: "Home", href: "/admin/dashboard" },
          { label: "Products", href: "/admin/products" },
          { label: "Bulk Upload" },
        ]}
      />

      <h1 className="font-serif text-2xl font-semibold text-foreground">Bulk Product Upload</h1>
      <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
        Two steps: upload a CSV to create the products, then upload their photos as a batch and
        they&apos;ll be matched to the right product by filename — no image URLs or storage access needed.
      </p>

      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_340px]">
      <div className="max-w-2xl">
        <StepTabs
          steps={[
            {
              label: "Product Data",
              state: upload.data && upload.data.successCount > 0 ? "complete" : "active",
            },
            {
              label: "Product Photos",
              state: !upload.data || upload.data.successCount === 0
                ? "upcoming"
                // A successful photo batch completes the step on its own — "Finish" navigates
                // away in the same instant it'd flip this to complete, so waiting on it alone
                // means the 100% state is never actually visible.
                : matchImages.isSuccess || finished
                  ? "complete"
                  : "active",
            },
          ]}
        />

      <section className="mt-6 max-w-2xl">
        <h2 className="font-serif text-lg font-semibold text-foreground">Step 1 — Product Data</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          One product per row. Existing slugs are rejected, not updated. Up to 1,000 rows and 2MB per
          file. Separate multiple sizes, colours or image filenames with semicolons. The{" "}
          <code className="font-mono text-xs">images</code> column holds plain filenames (e.g.{" "}
          <code className="font-mono text-xs">red-dress-1.jpg;red-dress-2.jpg</code>) — not URLs;
          you&apos;ll upload the actual photos in Step 2 below.{" "}
          <strong className="font-medium text-foreground">
            Required — a row with no images listed is rejected, not imported.
          </strong>
        </p>
        <p className="mt-3 rounded-lg bg-muted px-3.5 py-2.5 font-mono text-xs text-foreground/80">
          {COLUMNS}
        </p>
        <a
          href="/bulk-upload-template.csv"
          download
          className="mt-3 inline-block text-sm font-medium text-primary hover:underline"
        >
          Download CSV template
        </a>

        <form onSubmit={handleCsvSubmit} className="mt-4 flex flex-col gap-4">
          <input
            type="file"
            accept=".csv,text/csv"
            disabled={upload.isPending}
            onChange={(e) => handleCsvChange(e.target.files?.[0])}
            className="text-sm text-foreground file:mr-4 file:rounded-full file:border file:border-border-subtle file:bg-background file:px-4 file:py-2 file:text-sm file:font-medium"
          />
          {csvClientError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {csvClientError}
            </p>
          )}
          {upload.isError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {csvError}
            </p>
          )}
          <Button type="submit" disabled={!csvFile || upload.isPending} className="self-start">
            {upload.isPending ? "Uploading…" : "Upload Products"}
          </Button>
        </form>

        {upload.data && (
          <div className="mt-6">
            <h3 className="font-serif text-base font-semibold text-foreground">
              {upload.data.successCount} imported, {upload.data.errorCount} failed
            </h3>
            <div className="mt-3 overflow-x-auto rounded-xl border border-border-subtle">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border-subtle bg-muted text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Row</th>
                    <th className="px-4 py-3">Slug</th>
                    <th className="px-4 py-3">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {upload.data.rows.map((row) => (
                    <tr key={row.rowNumber} className="border-b border-border-subtle last:border-0">
                      <td className="px-4 py-3 text-muted-foreground">{row.rowNumber}</td>
                      <td className="px-4 py-3 text-foreground">{row.slug ?? "—"}</td>
                      <td className="px-4 py-3">
                        {row.success ? (
                          <span className="text-primary">Imported</span>
                        ) : (
                          <span className="text-red-700">{row.error ?? "Failed"}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {upload.data && upload.data.successCount > 0 && (
        <section className="mt-10 max-w-2xl border-t border-border-subtle pt-8">
          <h2 className="font-serif text-lg font-semibold text-foreground">Step 2 — Product Photos</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Select every photo for the products you just imported, all at once — each one is matched to
            its product by filename, exactly as spelled in that product&apos;s{" "}
            <code className="font-mono text-xs">images</code> column. Up to {MAX_IMAGE_FILES} photos,
            5MB each.
          </p>

          <form onSubmit={handlePhotosSubmit} className="mt-4 flex flex-col gap-4">
            <input
              key={photoInputKey}
              type="file"
              accept="image/*"
              multiple
              disabled={matchImages.isPending}
              onChange={(e) => handlePhotosChange(e.target.files)}
              className="text-sm text-foreground file:mr-4 file:rounded-full file:border file:border-border-subtle file:bg-background file:px-4 file:py-2 file:text-sm file:font-medium"
            />
            {photoFiles.length > 0 && (
              <p className="text-xs text-muted-foreground">{photoFiles.length} photo(s) selected.</p>
            )}
            {photoClientError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {photoClientError}
              </p>
            )}
            {matchImages.isError && (
              <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {photoError}
              </p>
            )}
            <Button type="submit" disabled={photoFiles.length === 0 || matchImages.isPending} className="self-start">
              {matchImages.isPending ? "Uploading…" : "Upload Photos"}
            </Button>
          </form>

          {matchImages.data && (
            <div className="mt-6 flex flex-col gap-5">
              <div>
                <h3 className="font-serif text-base font-semibold text-foreground">
                  {matchImages.data.matched.length} matched
                  {matchImages.data.unmatched.length > 0 && `, ${matchImages.data.unmatched.length} unmatched`}
                </h3>
                {matchImages.data.matched.length > 0 && (
                  <ul className="mt-2 text-sm text-foreground/80">
                    {matchImages.data.matched.map((m) => (
                      <li key={m.fileName}>
                        <span className="text-primary">{m.fileName}</span> → {m.slug}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {matchImages.data.unmatched.length > 0 && (
                <div className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  <p className="font-medium">
                    These filenames didn&apos;t match anything waiting on a photo — check the spelling
                    against the product&apos;s <code className="font-mono text-xs">images</code> column:
                  </p>
                  <ul className="mt-1 list-disc pl-5">
                    {matchImages.data.unmatched.map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                  </ul>
                </div>
              )}

              {matchImages.data.stillPending.length > 0 && (
                <div className="rounded-lg bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
                  <p className="font-medium">Still missing photos for:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {matchImages.data.stillPending.map((p) => (
                      <li key={p.slug}>
                        {p.slug}: {p.fileNames.join(", ")}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-amber-800/80">
                    You can upload another photo batch above, or finish now and add these later
                    from each product&apos;s own edit page.
                  </p>
                </div>
              )}
            </div>
          )}

          <Button type="button" variant="outline" onClick={handleFinish} className="mt-6">
            Finish — View Products
          </Button>
        </section>
      )}
      </div>

      <div className="lg:sticky lg:top-6 lg:self-start">
        <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Preview
        </p>
        <BatchPreview slugs={createdSlugs} />
      </div>
      </div>
    </div>
  );
}
