# Kharcha Mobile Application Instructions

## Project context

- Application: Kharcha
- Location: `apps/mobile`
- Framework: Expo ~58.1.0
- React Native: 0.88.1
- React: 19.3.0
- Navigation: Expo Router
- Styling: NativeWind
- Database layer: Drizzle ORM
- Primary platform: Android
  Always inspect the current source and installed package versions before implementation. Do not assume APIs from older Expo or React Native releases are compatible.

## Required skill usage

Select skills according to the task:

- `mobile-ui-ux`: before designing or substantially changing user flows, screens or navigation.
- `android-unslop`: when auditing or refining visual design and Android usability.
- `expo-react-native-engineering`: for normal mobile implementation and Expo workflows.
- `android-engineering`: only for native Android code, Gradle configuration, platform APIs or native modules.
  For substantial screen work, combine the relevant UX, visual and Expo engineering skills.

## UX and visual quality

- Prioritize clarity, speed, consistency and low-friction interactions.
- Respect Android interaction conventions and system insets.
- Maintain consistent typography, spacing, colors, icons, radii and component behavior.
- Avoid generic template-like interfaces and unnecessary decoration.
- Design all relevant states: loading, empty, error, success, pressed, focused and disabled.
- Consider accessibility, touch target sizes, contrast and text scaling.
- Reuse established Kharcha design patterns. Do not invent a second design system.

## Implementation rules

- Inspect existing screens, components, navigation and state management before editing.
- Follow existing Expo Router and React Native conventions.
- Prefer existing dependencies and shared components.
- Avoid unnecessary web-only APIs and browser assumptions.
- Respect safe areas, keyboard behavior, Android back navigation and lifecycle behavior.
- Keep business logic separate from presentation where the existing architecture supports it.
- Do not introduce mock data into production flows unless explicitly requested.

## Local data and security

- Preserve existing Drizzle schemas, migrations and database behavior.
- Treat locally stored financial data and encryption-related material as sensitive.
- Do not bypass authentication, secure storage or database protection.
- Never log sensitive financial records, credentials or encryption keys.
- Ask before destructive database changes or data resets.

## Verification

Run commands from `apps/mobile`:

- `npm run lint`
- `npm run typecheck`
- `npm run test`
- `npm run doctor`
- `npm run android` when a native Android run is needed.
  Verify meaningful UI changes on an Android device or emulator when possible. Check layout, keyboard behavior, navigation, system bars and touch interactions.
  Do not claim device verification if it was not performed.

## UI rule (mandatory)

For mobile UI work only, read `apps/mobile/UI_LANGUAGE.md` before building or changing any screen, component or sheet. Follow it exactly. It takes precedence over conflicting visual rules in DESIGN.md, DESIGN_RULES.md and UX-PRINCIPLES.md. Reuse existing patterns and tokens. If a pattern is missing, compose the nearest one and mention it in the report.
