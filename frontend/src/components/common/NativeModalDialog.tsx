import React, { useEffect, useRef } from 'react';

interface NativeModalDialogProps {
  isOpen: boolean;
  onRequestClose: () => void;
  labelledBy: string;
  maxWidthClass?: string;
  lightDismiss?: boolean;
  children: React.ReactNode;
}

/**
 * Native <dialog> modal wrapper using showModal() for built-in top-layer stacking,
 * inert background, focus containment, Esc cancellation, and overscroll containment.
 */
export const NativeModalDialog: React.FC<NativeModalDialogProps> = ({
  isOpen,
  onRequestClose,
  labelledBy,
  maxWidthClass = 'w-full sm:max-w-3xl',
  lightDismiss = false,
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pointerDownOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleCancel = (e: Event) => {
      e.preventDefault();
      onRequestClose();
    };

    dialog.addEventListener('cancel', handleCancel);
    return () => {
      dialog.removeEventListener('cancel', handleCancel);
    };
  }, [onRequestClose]);

  if (!isOpen) return null;

  const isOutsideDialogBox = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    );
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={labelledBy}
      {...(lightDismiss ? ({ closedby: 'any' } as Record<string, string>) : {})}
      onPointerDown={(e) => {
        if (!lightDismiss) return;
        pointerDownOutsideRef.current = isOutsideDialogBox(e);
      }}
      onPointerUp={(e) => {
        if (!lightDismiss) return;
        if (pointerDownOutsideRef.current && isOutsideDialogBox(e)) {
          pointerDownOutsideRef.current = false;
          onRequestClose();
        }
      }}
      className={`sbu-native-dialog ${maxWidthClass}`}
    >
      <div className="w-full max-h-modal bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden sbu-modal-enter text-left">
        {children}
      </div>
    </dialog>
  );
};
