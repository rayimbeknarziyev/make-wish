import { Component, useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice" role="status">
      {children}
    </div>
  )
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <span className="shimmer-star">✦</span>
      <p>Собираем волшебство…</p>
    </div>
  )
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <button
        className="icon-btn dialog-close"
        onClick={close}
        aria-label="Закрыть"
      >
        <X />
      </button>
      <h2>{title}</h2>
      {children}
    </dialog>
  )
}
export class ErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="narrow panel">
        <h1>Волшебству нужна минутка</h1>
        <p>Не удалось открыть страницу. Попробуйте загрузить её ещё раз.</p>
        <button onClick={() => location.reload()}>Попробовать снова</button>
      </main>
    ) : (
      this.props.children
    )
  }
}
