export interface TelegramUser {
  first_name?: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
}

interface TelegramWebApp {
  ready: () => void;
  expand: () => void;
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramUser;
  };
  openTelegramLink?: (url: string) => void;
  colorScheme?: "light" | "dark";
  themeParams?: {
    bg_color?: string;
    text_color?: string;
    button_color?: string;
    button_text_color?: string;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}

export function initializeTelegramApp(): TelegramWebApp | undefined {
  if (typeof window === "undefined") return undefined;

  const webApp = window.Telegram?.WebApp;
  if (!webApp) return undefined;

  webApp.ready();
  webApp.expand();
  return webApp;
}

export function getTelegramUser(): TelegramUser | undefined {
  if (typeof window === "undefined") return undefined;
  return window.Telegram?.WebApp?.initDataUnsafe?.user;
}

export function shareInviteLink(url: string, text: string): void {
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const webApp = typeof window !== "undefined" ? window.Telegram?.WebApp : undefined;

  if (webApp?.openTelegramLink) {
    webApp.openTelegramLink(shareUrl);
    return;
  }

  if (typeof window !== "undefined") {
    window.open(shareUrl, "_blank", "noopener,noreferrer");
  }
}
