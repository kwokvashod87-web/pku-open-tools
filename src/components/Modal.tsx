import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  titleId: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ titleId, closeLabel, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);

  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    if (!closing) return;
    const dialog = ref.current!;
    // Reduced motion (or no CSS animation) closes immediately.
    if (!dialog.getAnimations().length) onClose();
  }, [closing, onClose]);

  return (
    <dialog
      ref={ref}
      className="modal"
      aria-modal="true"
      aria-labelledby={titleId}
      data-closing={closing}
      onCancel={event => {
        event.preventDefault();
        setClosing(true);
      }}
      onAnimationEnd={event => {
        if (closing && event.animationName === 'modal-out') onClose();
      }}
      onClick={event => {
        if (event.target === event.currentTarget) setClosing(true);
      }}
    >
      <div className="modal-frame">
        <button
          className="modal-close"
          type="button"
          aria-label={closeLabel}
          onClick={() => setClosing(true)}
        >
          <X size={18} />
        </button>
        {children}
      </div>
    </dialog>
  );
}
