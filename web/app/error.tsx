"use client";
import { ErrorMessage } from "@/components/ui/states";

export default function ErrorPage({ reset }: { error: Error; reset(): void }) {
  return <ErrorMessage onRetry={reset} />;
}
