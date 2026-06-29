import React, { createContext, useContext, useEffect } from 'react';
import { createTheme, ThemeProvider as MuiThemeProvider, Theme } from '@mui/material/styles';

interface ThemeContextType {
  darkMode: boolean;
  toggleDarkMode: () => void;
  theme: Theme;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const darkMode = false;
  const toggleDarkMode = () => {};

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('dark');
    localStorage.setItem('theme', 'light');
  }, []);

  const theme = createTheme({
    palette: {
      mode: darkMode ? 'dark' : 'light',
      primary: {
        main: darkMode ? '#8C4A2F' : '#7A1F1F', // Reddish Brown in dark mode, Brick Red in light mode
      },
      secondary: {
        main: darkMode ? '#D8A25E' : '#8C4A2F', // Gold in dark mode, Reddish Brown in light mode
      },
      background: {
        default: darkMode ? '#2E0A0A' : '#FFF5CB', // Dark Maroon vs. Warm Cream
        paper: darkMode ? '#4A1212' : '#FFFDF2', // Medium Maroon vs. Rich Soft Cream
      },
      text: {
        primary: darkMode ? '#FFF5CB' : '#5A3A22', // Warm Cream vs. Dark Brown
        secondary: darkMode ? '#D8A25E' : '#8C4A2F', // Soft Gold vs. Reddish Brown
      },
    },
    typography: {
      fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
      h1: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700 },
      h2: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700 },
      h3: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600 },
      h4: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600 },
      h5: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600 },
      h6: { fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 600 },
    },
    shape: {
      borderRadius: 16,
    },
  });

  return (
    <ThemeContext.Provider value={{ darkMode, toggleDarkMode, theme }}>
      <MuiThemeProvider theme={theme}>{children}</MuiThemeProvider>
    </ThemeContext.Provider>
  );
};

export const useAppTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useAppTheme must be used within ThemeProvider');
  return context;
};
