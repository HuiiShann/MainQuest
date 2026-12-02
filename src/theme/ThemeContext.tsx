import React, { createContext, useContext } from 'react';
import { AppTheme, PixelDarkTheme, PixelPinkTheme } from './pixelDarkTheme';

/**
 * Active-theme context. App.tsx owns the choice (persisted in AsyncStorage);
 * every screen reads the theme from here instead of importing a constant,
 * so swapping themes re-renders the whole tree instantly.
 */

export const THEMES: Record<string, AppTheme> = {
  pixel_dark: PixelDarkTheme,
  pixel_pink: PixelPinkTheme,
};

export const DEFAULT_THEME_ID = 'pixel_dark';

const ThemeContext = createContext<AppTheme>(PixelDarkTheme);

export function ThemeProvider({ theme, children }: { theme: AppTheme; children: React.ReactNode }) {
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): AppTheme {
  return useContext(ThemeContext);
}
