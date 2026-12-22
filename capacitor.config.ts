import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.storvv.app',
  appName: 'Storvv',
  webDir: 'dist',
  server: {
    iosScheme: 'capacitor',
  },
  ios: {
    /**
     * Edge-to-edge WebView; safe areas via CSS env(safe-area-inset-*).
     * "automatic" shrinks the WebView and shows black letterboxing above/below the app.
     */
    contentInset: 'never',
    /** Light canvas; AppBridgeViewController switches it for dark mode. */
    backgroundColor: '#f3f4f7',
  },
  plugins: {
    Keyboard: {
      /** Keyboard overlays the WebView; drawer padding follows keyboard height in CSS. */
      resize: 'none',
    },
    SplashScreen: {
      /** We hide it from JS once the shell has painted (useNativeAppChrome), to avoid a white flash. */
      launchAutoHide: false,
      backgroundColor: '#f3f4f7',
    },
    StatusBar: {
      /** Edge-to-edge: the status bar sits over the WebView. Style follows the theme at runtime
       *  (useNativeAppChrome). LIGHT = dark text, matching the light sign-in launch screen. */
      overlaysWebView: true,
      style: 'LIGHT',
    },
    SocialLogin: {
      /** Only bundle what we use; Apple stays on (system API) for Sign in with Apple. */
      providers: {
        google: true,
        apple: true,
        facebook: false,
        twitter: false,
      },
    },
  },
}

export default config
