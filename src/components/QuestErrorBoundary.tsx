import React from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';

interface QuestErrorBoundaryProps {
  children: React.ReactNode;
}

interface QuestErrorBoundaryState {
  hasError: boolean;
}

export class QuestErrorBoundary extends React.Component<
  QuestErrorBoundaryProps,
  QuestErrorBoundaryState
> {
  constructor(props: QuestErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): QuestErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Observatory error boundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          className="flex min-h-screen w-screen flex-col items-center justify-center p-6 text-center text-[#fff3cf]"
          style={{
            background:
              'radial-gradient(ellipse 80% 70% at 50% 35%, #11224a 0%, #071026 55%, #040814 100%)',
          }}
        >
          <div className="cinema-glass max-w-md rounded-2xl p-6">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#e6b85c]/45 bg-[#e6b85c]/15 text-[#f3d082]">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="font-display cinema-gold-title text-xl font-bold">
              Магия обсерватории перезапускается
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#cbefff]">
              Прогресс Миланы и Насти автоматически сохранён в браузере и на
              сервере. Нажмите кнопку, чтобы продолжить с того же этапа.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false })}
                className="cinema-btn-obsidian inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                Восстановить сцену
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="cinema-btn-gold inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Перезагрузить без потери этапа</span>
              </button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
