import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'inter-ui/inter-variable-latin.css'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './lib/theme'
import { TooltipProvider } from './components/ui/tooltip'
import { ToastProvider } from './components/ui/toast'
import { MotionConfig } from 'motion/react'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
    <ThemeProvider>
      <TooltipProvider>
        <ToastProvider position="bottom-left">
          <App />
        </ToastProvider>
      </TooltipProvider>
    </ThemeProvider>
    </MotionConfig>
  </StrictMode>,
)
