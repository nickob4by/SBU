import React, { createContext, useContext, useState, useCallback, useMemo, useRef } from 'react';
import { ConfirmDialogModal } from '../components/common/ConfirmDialogModal';
import { ToastContainer } from '../components/common/ToastContainer';

export type DialogVariant = 'danger' | 'warning' | 'info';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: DialogVariant;
  targetBadge?: string;
  details?: string;
}

export interface AlertOptions {
  title: string;
  message: string;
  buttonText?: string;
  variant?: DialogVariant;
  targetBadge?: string;
}

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

interface NotificationContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  alert: (options: AlertOptions) => Promise<void>;
  notify: {
    success: (message: string, duration?: number) => void;
    error: (message: string, duration?: number) => void;
    warning: (message: string, duration?: number) => void;
    info: (message: string, duration?: number) => void;
  };
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Confirm/Alert Modal State
  const [modalState, setModalState] = useState<{
    isOpen: boolean;
    isAlertOnly: boolean;
    options: ConfirmOptions;
  }>({
    isOpen: false,
    isAlertOnly: false,
    options: { title: '', message: '' },
  });

  const resolverRef = useRef<((value: boolean) => void) | null>(null);

  // Floating Toasts State
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setModalState({
        isOpen: true,
        isAlertOnly: false,
        options: {
          variant: 'danger',
          confirmText: 'Confirm',
          cancelText: 'Cancel',
          ...options,
        },
      });
    });
  }, []);

  const alert = useCallback((options: AlertOptions): Promise<void> => {
    return new Promise((resolve) => {
      resolverRef.current = () => resolve();
      setModalState({
        isOpen: true,
        isAlertOnly: true,
        options: {
          variant: options.variant || 'warning',
          confirmText: options.buttonText || 'Understood',
          cancelText: '',
          title: options.title,
          message: options.message,
          targetBadge: options.targetBadge,
        },
      });
    });
  }, []);

  const handleConfirmClose = (result: boolean) => {
    setModalState((prev) => ({ ...prev, isOpen: false }));
    if (resolverRef.current) {
      resolverRef.current(result);
      resolverRef.current = null;
    }
  };

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((type: ToastType, message: string, duration = 3500) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, message, duration }]);
  }, []);

  const notifySuccess = useCallback((msg: string, dur?: number) => addToast('success', msg, dur), [addToast]);
  const notifyError = useCallback((msg: string, dur?: number) => addToast('error', msg, dur), [addToast]);
  const notifyWarning = useCallback((msg: string, dur?: number) => addToast('warning', msg, dur), [addToast]);
  const notifyInfo = useCallback((msg: string, dur?: number) => addToast('info', msg, dur), [addToast]);

  const notify = useMemo(
    () => ({
      success: notifySuccess,
      error: notifyError,
      warning: notifyWarning,
      info: notifyInfo,
    }),
    [notifySuccess, notifyError, notifyWarning, notifyInfo]
  );

  const contextValue = useMemo(
    () => ({ confirm, alert, notify }),
    [confirm, alert, notify]
  );

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
      
      {/* Global Modal Confirmation / Alert Dialog */}
      <ConfirmDialogModal
        isOpen={modalState.isOpen}
        isAlertOnly={modalState.isAlertOnly}
        options={modalState.options}
        onClose={() => handleConfirmClose(false)}
        onConfirm={() => handleConfirmClose(true)}
      />

      {/* Global Top-Right Floating Toast Notifications */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context.notify;
};

export const useConfirm = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useConfirm must be used within a NotificationProvider');
  }
  return {
    confirm: context.confirm,
    alert: context.alert,
  };
};
