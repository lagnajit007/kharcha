// App entry. The background SMS task must be defined before Expo Router loads, because Android can
// start the app just to run that task, without rendering any screen.
import "./src/dev-warnings";
import "./src/capture/background";
import "expo-router/entry";
