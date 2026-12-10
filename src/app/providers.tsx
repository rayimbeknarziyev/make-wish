import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LayoutGroup, MotionConfig } from 'motion/react'
import { AuthProvider } from '../features/auth/AuthProvider'
import { ErrorBoundary } from '../components/ui'
import type { ReactNode } from 'react'
const client = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: true, retry: 1 } },
})
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={client}>
        <AuthProvider>
          <MotionConfig reducedMotion="user">
            <LayoutGroup>{children}</LayoutGroup>
          </MotionConfig>
        </AuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
