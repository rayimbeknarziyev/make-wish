import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Navigate } from 'react-router-dom'
import Shell from '../components/layout/Shell'
import { useAuth } from '../features/auth/AuthProvider'
import { Loading } from '../components/ui'
const Home = lazy(() => import('../pages/HomePage'))
const Auth = lazy(() => import('../pages/AuthPage'))
const Pair = lazy(() => import('../pages/PairPage'))
const Callback = lazy(() => import('../pages/CallbackPage'))
const Adventure = lazy(() => import('../pages/AdventurePage'))
const Admin = lazy(() => import('../pages/AdminPage'))
const Certificate = lazy(() => import('../pages/CertificatePage'))
const Room = lazy(() => import('../pages/RoomPage'))
const Economy = lazy(() => import('../pages/EconomyPage'))
const ParentEconomy = lazy(() => import('../pages/ParentEconomyPage'))
function Load({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Loading />}>{children}</Suspense>
}
function Protected({
  children,
  parentOnly = false,
}: {
  children: ReactNode
  parentOnly?: boolean
}) {
  const auth = useAuth()
  if (auth.loading) return <Loading />
  if (!auth.user)
    return <Navigate to={parentOnly ? '/login' : '/pair'} replace />
  if (parentOnly && !auth.parent)
    return (
      <main className="narrow panel">
        <h1>Этот кабинет для родителей</h1>
        <p>Нужен подтверждённый родительский аккаунт.</p>
        <a href="/">Вернуться к ёлке</a>
      </main>
    )
  return <Load>{children}</Load>
}
export const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      {
        path: '/adventure/:day/room/:roomNumber',
        element: (
          <Protected>
            <Room />
          </Protected>
        ),
      },
      ...['/wallet', '/shop', '/my-gifts', '/holiday'].map((path) => ({
        path,
        element: (
          <Protected>
            <Economy />
          </Protected>
        ),
      })),
      ...[
        '/admin/shop',
        '/admin/gifts',
        '/admin/gift-orders',
        '/admin/rewards',
      ].map((path) => ({
        path,
        element: (
          <Protected parentOnly>
            <ParentEconomy />
          </Protected>
        ),
      })),
      {
        path: '/',
        element: (
          <Load>
            <Home />
          </Load>
        ),
      },
      ...['/login', '/register', '/forgot-password', '/reset-password'].map(
        (path) => ({
          path,
          element: (
            <Load>
              <Auth key={path} />
            </Load>
          ),
        }),
      ),
      {
        path: '/auth/callback',
        element: (
          <Load>
            <Callback />
          </Load>
        ),
      },
      {
        path: '/pair',
        element: (
          <Load>
            <Pair />
          </Load>
        ),
      },
      {
        path: '/adventure/:day',
        element: (
          <Protected>
            <Adventure />
          </Protected>
        ),
      },
      ...[
        '/admin',
        '/admin/children',
        '/admin/missions',
        '/admin/settings',
        '/admin/devices',
      ].map((path) => ({
        path,
        element: (
          <Protected parentOnly>
            <Admin />
          </Protected>
        ),
      })),
      {
        path: '/certificate',
        element: (
          <Protected>
            <Certificate />
          </Protected>
        ),
      },
      {
        path: '*',
        element: (
          <main className="narrow empty-state">
            <div className="certificate-stars">✧</div>
            <h1>
              Кажется, эта тропинка
              <br />
              затерялась в снегу
            </h1>
            <p>Но волшебная ёлка всегда ждёт тебя.</p>
            <a className="gold-btn" href="/">
              Вернуться к сказке
            </a>
          </main>
        ),
      },
    ],
  },
])
