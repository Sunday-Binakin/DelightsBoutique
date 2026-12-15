import { describe, expect, it } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ConfirmDialogProvider } from "@/components/ui/ConfirmDialogProvider";
import { confirmDiscardUnsaved, useMarkUnsaved } from "./unsaved-changes";

function DirtyForm({ dirty }: { dirty: boolean }) {
  useMarkUnsaved(dirty);
  return null;
}

function renderWithProvider(dirty: boolean) {
  return render(
    <ConfirmDialogProvider>
      <DirtyForm dirty={dirty} />
    </ConfirmDialogProvider>,
  );
}

describe("unsaved changes", () => {
  it("allows leaving without asking when nothing is dirty", async () => {
    renderWithProvider(false);
    await expect(confirmDiscardUnsaved()).resolves.toBe(true);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("asks before discarding a dirty form and honours the answer", async () => {
    renderWithProvider(true);

    const cancelled = confirmDiscardUnsaved();
    fireEvent.click(await screen.findByText("Cancel"));
    await expect(cancelled).resolves.toBe(false);

    const confirmed = confirmDiscardUnsaved();
    fireEvent.click(await screen.findByText("Leave"));
    await expect(confirmed).resolves.toBe(true);
  });

  it("stops guarding once the dirty form unmounts", async () => {
    const { unmount } = renderWithProvider(true);
    unmount();

    await expect(confirmDiscardUnsaved()).resolves.toBe(true);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("stops guarding when the form becomes clean", async () => {
    const { rerender } = render(
      <ConfirmDialogProvider>
        <DirtyForm dirty />
      </ConfirmDialogProvider>,
    );
    rerender(
      <ConfirmDialogProvider>
        <DirtyForm dirty={false} />
      </ConfirmDialogProvider>,
    );

    await expect(confirmDiscardUnsaved()).resolves.toBe(true);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
