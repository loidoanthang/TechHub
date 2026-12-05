export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

export interface ToastOptions {
  description?: string;
  action?: ToastAction;
  duration?: number;
}

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  description?: string;
  action?: ToastAction;
  duration?: number;
}

declare global {
  interface WindowEventMap {
    "techhub:toast": CustomEvent<ToastItem>;
  }
}

export const toast = {
  success: (message: string, options?: ToastOptions) => emitToast(message, "success", options),
  error: (message: string, options?: ToastOptions) => emitToast(message, "error", options),
  info: (message: string, options?: ToastOptions) => emitToast(message, "info", options),
  warning: (message: string, options?: ToastOptions) => emitToast(message, "warning", options),
};

function emitToast(message: string, type: ToastType, options?: ToastOptions) {
  if (typeof window !== "undefined") {
    const event = new CustomEvent("techhub:toast", {
      detail: {
        id: Math.random().toString(36).substring(2, 9),
        message,
        type,
        description: options?.description,
        action: options?.action,
        duration: options?.duration,
      },
    });
    window.dispatchEvent(event);
  }
}
