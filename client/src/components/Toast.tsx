import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';

type Tone = 'success' | 'error' | 'info';

interface ToastItem {
  id: number;
  tone: Tone;
  message: string;
}

interface ToastContextValue {
  notify: (message: string, tone?: Tone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems(current => current.filter(item => item.id !== id));
  }, []);

  const notify = useCallback((message: string, tone: Tone = 'info') => {
    counter.current += 1;
    const id = counter.current;
    setItems(current => [...current.slice(-3), { id, tone, message }]);
    window.setTimeout(() => dismiss(id), tone === 'error' ? 6500 : 4200);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-atomic="false">
        {items.map(item => (
          <div key={item.id} className="toast" data-tone={item.tone} role="status">
            <span className="mt-0.5 shrink-0" aria-hidden="true">
              {item.tone === 'error'
                ? <AlertCircle size={17} />
                : item.tone === 'success'
                  ? <Check size={17} />
                  : <span className="block h-2 w-2 rounded-full bg-[var(--accent)]" />}
            </span>
            <span className="min-w-0 flex-1">{item.message}</span>
            <button
              type="button"
              className="icon-btn -mr-1 -mt-1 h-7 w-7"
              onClick={() => dismiss(item.id)}
              aria-label="Chiudi notifica"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast deve essere usato dentro ToastProvider');
  return context;
}
