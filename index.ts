import { registerRootComponent } from 'expo';

import './src/background'; // 백그라운드 리필 작업 정의 (앱 시작 전에 등록돼야 함)
import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
