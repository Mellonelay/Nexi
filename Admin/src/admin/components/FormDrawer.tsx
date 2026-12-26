import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface FormDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  badges?: ReactNode;
  submitLabel?: string;
  cancelLabel?: string;
  submitVariant?: "default" | "destructive" | "outline";
  submitDisabled?: boolean;
  onSubmit: () => Promise<void> | void;
  onCancel?: () => void;
  children: ReactNode;
  side?: "left" | "right";
  widthClassName?: string;
  testId?: string;
}

/** Wraps a right-side sheet with a bottom action bar for consequential edits. */
export function FormDrawer({
  open,
  onOpenChange,
  title,
  description,
  badges,
  submitLabel = "Save",
  cancelLabel = "Cancel",
  submitVariant = "default",
  submitDisabled,
  onSubmit,
  onCancel,
  children,
  side = "right",
  widthClassName = "sm:max-w-lg md:max-w-xl",
  testId = "form-drawer",
}: FormDrawerProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (!open && !inFlight.current) setError(null);
  }, [open]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitDisabled || pending || inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setPending(true);
    try {
      await onSubmit();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save changes. Review the form and try again.",
      );
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function handleCancel() {
    if (inFlight.current) return;
    onCancel?.();
    onOpenChange(false);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next || !inFlight.current) onOpenChange(next);
      }}
    >
      <SheetContent
        side={side}
        data-testid={testId}
        closeDisabled={pending}
        onEscapeKeyDown={(event) => {
          if (inFlight.current) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (inFlight.current) event.preventDefault();
        }}
        className={cn("flex w-full flex-col p-0 sm:max-w-lg", widthClassName)}
      >
        <form onSubmit={handleSubmit} aria-busy={pending} className="flex h-full flex-col">
          <SheetHeader className="border-b border-border/60 px-6 py-4 text-left">
            <SheetTitle className="flex flex-wrap items-center gap-2 text-lg text-foreground">
              <span className="truncate">{title}</span>
              {badges}
            </SheetTitle>
            {description ? (
              <SheetDescription className="text-xs text-muted-foreground">
                {description}
              </SheetDescription>
            ) : null}
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-6 py-5">
            <fieldset disabled={pending} className="flex min-w-0 flex-col gap-4">
              {children}
            </fieldset>
            {error && (
              <p role="alert" className="mt-3 break-words text-sm text-destructive">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border/60 bg-background/95 px-6 py-3 backdrop-blur">
            <Button
              type="button"
              variant="outline"
              onClick={handleCancel}
              disabled={pending}
              data-testid={`${testId}-cancel`}
            >
              {cancelLabel}
            </Button>
            <Button
              type="submit"
              variant={submitVariant}
              disabled={submitDisabled || pending}
              data-testid={`${testId}-submit`}
            >
              {pending ? "Working…" : submitLabel}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
