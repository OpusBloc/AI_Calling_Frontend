"use client";

import { ReactNode, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";

import AuthGuard from "@/components/auth/AuthGuard";
import { ClientOnly } from "@/components/ClientOnly";
import { ConfirmHost } from "@/components/ConfirmDialog";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: false,
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <ClientOnly>
      <QueryClientProvider client={queryClient}>
        <AuthGuard>{children}</AuthGuard>
      </QueryClientProvider>
      <ConfirmHost />
      <Toaster
        position="top-right"
        gutter={8}
        containerStyle={{ top: 16, right: 16, zIndex: 80, maxWidth: "calc(100vw - 2rem)" }}
        toastOptions={{ duration: 4000, style: { background: "transparent", boxShadow: "none", maxWidth: 360 } }}
      />
    </ClientOnly>
  );
}
