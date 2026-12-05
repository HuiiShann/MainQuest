const isDemo = process.env.EXPO_PUBLIC_APP_VARIANT === 'demo';
const PROJECT_ID = '1cebefcc-551e-448e-b779-f7a4c1819033';

module.exports = {
  expo: {
    name: isDemo ? 'MainQuest (Demo)' : 'MainQuest',
    slug: 'mainQuest-app',
    owner: 'muxii',
    scheme: 'mainquest',
    version: '1.0.0',
    orientation: 'portrait',
    icon: './assets/icon_logo/icon.png',
    userInterfaceStyle: 'automatic',
    runtimeVersion: {
      policy: 'appVersion',
    },
    updates: {
      url: `https://u.expo.dev/${PROJECT_ID}`,
    },
    ios: {
      supportsTablet: true,
    },
    android: {
      package: isDemo ? 'com.mainquest.app.demo' : 'com.mainquest.app',
      adaptiveIcon: {
        backgroundColor: '#E6F4FE',
        foregroundImage: './assets/icon_logo/android-icon-foreground.png',
        backgroundImage: './assets/icon_logo/android-icon-background.png',
        monochromeImage: './assets/icon_logo/android-icon-monochrome.png',
      },
      permissions: [
        'android.permission.CAMERA',
        'android.permission.READ_MEDIA_IMAGES',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.INTERNET',
        'android.permission.ACCESS_NETWORK_STATE',
        'android.permission.PACKAGE_USAGE_STATS',
      ],
      predictiveBackGestureEnabled: false,
    },
    web: {
      favicon: './assets/icon_logo/favicon.png',
    },
    plugins: [
      'expo-web-browser',
      [
        'expo-camera',
        {
          cameraPermission:
            'Allow MainQuest to use the camera to scan parent/child QR codes and homework.',
        },
      ],
      [
        'expo-audio',
        {
          enableBackgroundPlayback: true,
          enableBackgroundRecording: false,
        },
      ],
      'expo-asset',
      'expo-font',
      './plugins/withUsageStats',
    ],
    extra: {
      eas: {
        projectId: PROJECT_ID,
      },
      appVariant: isDemo ? 'demo' : 'clean',
    },
  },
};
