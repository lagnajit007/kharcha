# Kharcha — UI/UX & Product Design Rules

**Purpose:** Persistent design and implementation rules for designing, refining, or implementing any Kharcha interface.

**How to use:** Keep this file at `apps/mobile/DESIGN_RULES.md`. Read it before making UI changes. Treat it as the default product-design contract across screens and features. If an existing implementation or product requirement conflicts with a rule, inspect the code and explain the conflict before changing established behaviour.

---

## 1. Product principles

Kharcha is a personal finance and expense-management app. Its interface should make money activity easy to understand, review, organize, and act on.

Prioritize, in this order:

1. **Clarity:** Users should understand balances, transactions, categories, and actions quickly.
2. **Trust:** Financial information must feel accurate, predictable, and private.
3. **Speed:** Common tasks should require minimal effort. UI must not wait for network-dependent work.
4. **Consistency:** The same component, pattern, terminology, and interaction should behave consistently throughout the app.
5. **Scalability:** Screens must remain usable as transactions, merchants, categories, and items grow.
6. **Accessibility:** Readable typography, sufficient contrast, clear touch targets, and understandable states.
7. **Polish:** Use restrained visual detail, deliberate spacing, and subtle motion. Avoid decoration that competes with financial information.

Do not add features, change business logic, or reinterpret product behaviour merely to make a screen look better.

---

## 2. Mandatory workflow before changing UI

Before implementing or redesigning a screen:

1. Inspect the existing screen, navigation, components, theme, tokens, and relevant data flow.
2. Identify the screen's primary user goal and most frequent action.
3. Reuse existing components and patterns where appropriate.
4. Check whether a similar screen or component already exists elsewhere in Kharcha.
5. Identify loading, empty, error, success, disabled, and long-content states.
6. Consider small Android screens, large text, keyboard visibility, and system safe areas.
7. Propose a concise implementation plan for substantial changes.
8. Implement the smallest coherent change that solves the problem.
9. Verify the result against these rules and existing functionality.

Do not invent data, fake interactions, or use decorative controls that do nothing. Do not replace real app data with hardcoded demo content.

---

## 3. Platform and implementation constraints

- Kharcha is an Android-first mobile application built with Expo and React Native.
- Respect the existing Expo SDK, React Native version, navigation library, state management, database, and project conventions.
- Prefer native-feeling Android interactions and platform-appropriate system insets.
- Use the existing icon library and design infrastructure where possible.
- Do not introduce a new UI library, chart library, animation library, or state-management dependency without first checking whether the project already has a suitable solution.
- Do not use web-only CSS, DOM APIs, or browser assumptions in native components.
- Support the existing light/dark theme architecture. Do not hardcode colors in individual screens when semantic tokens exist.
- Preserve existing SQLCipher encryption and local-first data handling.
- Never expose API keys or provider credentials in the mobile bundle.
- Avoid unnecessary backend services and network dependencies.

---

## 4. Visual direction

The visual identity should feel:

- Modern, calm, confident, and trustworthy.
- Minimal without feeling empty or generic.
- Premium through precision, not excessive decoration.
- Friendly enough for everyday personal finance.
- Data-focused without looking like an enterprise spreadsheet.

### Visual rules

- Establish a clear hierarchy between page title, key financial figures, section headings, supporting labels, and metadata.
- Use whitespace to separate content groups.
- Prefer subtle surface contrast, fine borders, and restrained elevation over heavy shadows.
- Use consistent corner radii and spacing within related component families.
- Avoid excessive gradients, glassmorphism, glowing effects, oversized illustrations, and decorative backgrounds.
- Avoid making every card a separate elevated container. Group related information logically.
- Do not use color as the only way to communicate income, expense, status, or selection.
- Keep financial figures easy to scan and align amounts consistently.
- Use tabular numerals for balances, totals, and transaction amounts where supported.
- Use Indian currency formatting (`₹`) and Indian digit grouping (e.g. `₹1,25,000`) where applicable.
- Keep labels concise and use plain language. Avoid unnecessary financial jargon.

### Color

- Use the existing approved Kharcha brand palette if one is already defined in the project.
- If tokens are missing, propose a coherent semantic palette before applying colors across multiple screens.
- Define semantic roles such as `background`, `surface`, `surfaceElevated`, `textPrimary`, `textSecondary`, `border`, `accent`, `income`, `expense`, `success`, `warning`, and `danger`.
- Define light and dark values for semantic roles.
- Do not invent a new accent color for an individual feature.
- Income and expense colors must remain distinguishable in both themes and must meet contrast requirements.

### Typography

- Reuse the project's existing typeface unless there is a deliberate, approved reason to change it.
- Define a consistent type scale for display values, page titles, section headings, body text, labels, captions, and button text.
- Use weight and size to establish hierarchy; do not rely on uppercase text everywhere.
- Avoid tiny metadata that becomes unreadable on common Android devices.
- Allow long merchant names and labels to wrap or truncate gracefully without overlapping amounts or controls.

---

## 5. Navigation and global actions

Kharcha's primary navigation has three destinations:

- **Home:** Financial overview.
- **Payments:** Transaction management.
- **Items:** Item or purchase management, following the existing product definition.

Add payment is an action, not a navigation destination.

### Bottom navigation rules

- Keep Home, Payments, and Items as the three primary navigation destinations unless product requirements explicitly change.
- Give the three destinations equal navigation importance.
- Do not place Quick Add as a fourth tab competing with the destinations.
- Use one separate floating Add payment action on Home, Payments, and Items, positioned above the bottom navigation surface; it is an action, not a fourth destination.
- Respect Android navigation/system-bar insets and ensure the FAB does not cover content.
- Keep the bottom navigation visually quiet and consistent across primary screens.
- Clearly distinguish the selected destination using more than color alone where appropriate.
- Do not add more bottom tabs just because new features are introduced. Prefer contextual navigation within the relevant destination.

### Add payment

- Show “Add payment” beside the plus icon before the tap; the label names the action and keeps it separate from destination navigation.
- Keep one centered Add payment action available on all three primary tabs; it is an action, not a fourth destination.
- Open the Add payment form directly.
- Use the shared 56 dp lime circular FAB with a neem plus, centered just above the floating navigation pill. Keep its accessible label as “Add payment”; do not collapse or expand it during scrolling.
- Include only actions that the app genuinely supports, such as adding an expense, income, or item.
- Keep action labels explicit; do not rely on icons alone.
- Make dismissal, back handling, and outside-tap behaviour consistent with other sheets.
- If the action requires a multi-step workflow, transition into the existing form rather than overloading the sheet.
- Avoid a FAB that obscures list rows, keyboard controls, or primary page actions.

---

## 6. Information architecture

Keep each destination focused on its own user goal.

### Home — overview

Home should answer: _"How are my finances doing?"_

Prioritize:

- Key balance or financial summary, using the app's actual data definitions.
- Income and expense overview for the selected period.
- A concise spending trend or breakdown.
- Relevant pending tasks, such as payments needing categorization.
- Recent transactions.
- Clear paths to detailed views.

Home is an overview, not a full transaction-management workspace. Avoid placing every advanced filter and data control here.

### Payments — transaction management

Payments should answer: _"What happened to my money, and how do I find or organize a transaction?"_

Use clear, mutually understandable views or segments based on existing product behaviour, for example:

- All payments.
- To Tag / needs review.
- Categorized.

Do not create duplicate tabs or statuses that overlap. Preserve the existing meaning of transaction states.

Prioritize:

- Search.
- A clear date-period control.
- A discoverable advanced-filter entry point.
- Transaction grouping by date or month when it improves scanning.
- Consistent merchant identity, description, category/status, and amount.
- Clear access to transaction details and tagging actions.

### Items — item management

Follow the actual existing definition of Items. Do not assume it is a shopping list, inventory, or catalogue without inspecting the product.

Choose filters and sort options that match the actual item data and user tasks. Do not copy the Payments filter set mechanically.

---

## 7. Search, filters, and data-heavy screens

Use progressive disclosure: expose the most useful controls first and reveal advanced controls only when requested.

### Default screen behaviour

- Provide search when users need to find a record among many.
- Show a compact date-period selector on time-based transaction views.
- Provide one clearly labelled Filters control for advanced filtering.
- Do not permanently display a long row of filter chips.
- Do not put every possible filter on the main screen.
- Keep sorting distinct from filtering.

### Advanced filter sheet

Use a consistent, reusable filter-sheet pattern. Depending on the data available, filters may include:

- Date range: common presets and a custom range.
- Transaction type: income / expense.
- Category: searchable multi-select.
- Merchant: searchable selection.
- Amount: minimum and maximum.
- Account or payment source, if supported.
- Tagging/categorization status, if supported.
- Other feature-specific fields only when useful.

Rules:

- Show only filters relevant to the current screen.
- Use searchable selection for long merchant/category lists.
- Make selected values and selection counts clear.
- Provide Reset and an explicit apply/show-results action when filters are staged.
- Show the matching result count when it can be calculated efficiently.
- Display active filters as removable chips or a concise active-filter summary.
- Make it easy to clear all filters.
- Preserve filter state when opening a record and returning, unless the user explicitly resets it.
- Avoid applying expensive queries on every keystroke or every individual selection when staged application is more appropriate.
- Ensure filter logic is reflected in the database query, not just by hiding already-loaded records in the UI.

### Search

- Debounce text input appropriately.
- Search only relevant indexed fields.
- Keep search responsive and avoid full-table scans.
- Handle partial matches and empty queries sensibly.
- Preserve the user's query when navigating into a record and back where appropriate.
- Provide clear empty and no-results states.

---

## 8. Large datasets and performance

The interface must remain responsive as data grows from dozens to thousands of records.

- Use the project's established virtualized list implementation.
- Use pagination or cursor-based loading where appropriate.
- Do not load the entire transaction history into React state.
- Use indexed database queries for filtering, sorting, and search.
- Avoid expensive filtering, sorting, parsing, or database operations inside render functions.
- Memoize components only where it provides a real benefit and does not make state stale.
- Avoid unnecessary re-renders of entire lists when one row changes.
- Use stable keys and stable callbacks where appropriate.
- Keep list row heights and image dimensions predictable to reduce layout shifts.
- Load images asynchronously and cache them.
- Never make a list wait for remote logos, metadata, or other network requests.
- Batch background work and deduplicate repeated requests.
- Keep UI updates incremental; do not reload an entire screen for a single record change.
- Measure performance on realistic data volumes rather than assuming it is fast.

---

## 9. Merchant identity and avatars

Use one shared merchant-identity system throughout the app.

### Identity and logo rules

- Merchant recognition and logo discovery are separate operations.
- Resolve merchant identity from normalized transaction/payee information, aliases, and reliable identifiers.
- Do not rely on a hardcoded list as the only way to recognize merchants.
- Do not assume a similar merchant name proves that two records refer to the same business.
- Prefer user-confirmed mappings and reliable exact matches.
- Use confidence thresholds for uncertain matches; do not aggressively assign a brand.
- Retrieve a logo only when the merchant-to-brand/domain association is sufficiently reliable.
- A favicon is a candidate asset, not proof of merchant identity.
- Respect provider licensing, rate limits, and API terms.
- Never send full transaction narration, amounts, personal transaction history, or transaction reference IDs to logo providers.

### Presentation rules

- Show a verified cached or bundled logo when available.
- If no reliable logo exists, show a generated initial or neutral avatar and keep the merchant's name visible.
- Never show a broken image or an empty avatar.
- Keep avatar size, shape, alignment, and fallback treatment consistent across Home, Payments, transaction details, search, and analytics.
- Use deterministic fallback styling so the same merchant looks consistent.
- Do not make merchant identity resolution a responsibility of the visual avatar component. The component should receive resolved presentation data.

### Performance and privacy

- Render the merchant name and fallback avatar immediately.
- Resolve local cached identity before attempting network discovery.
- Perform external discovery asynchronously.
- Cache verified results and negative results.
- Deduplicate concurrent resolution requests for the same merchant.
- Store metadata in the existing encrypted local database where appropriate; store image files in the app's private cache/filesystem.
- Do not put provider secrets in the app bundle.
- Support offline use with previously resolved identities and cached assets.

---

## 10. Component and interaction standards

Build reusable components for patterns used in multiple places.

Examples:

- Primary, secondary, text, and destructive buttons.
- Text fields and amount inputs.
- Search field.
- Merchant avatar.
- Transaction row.
- Summary/stat card.
- Category selector.
- Filter chip.
- Filter bottom sheet.
- Date-range selector.
- Bottom sheet/action sheet.
- Empty state.
- Loading skeleton or progress indicator.
- Error and confirmation states.

For each reusable component:

- Define variants and states explicitly.
- Keep spacing, typography, shape, and interaction consistent.
- Use clear names and predictable props.
- Support light and dark themes.
- Avoid creating near-duplicate components for slightly different screens.
- Do not abstract a component prematurely if its behaviour is genuinely different.

### Touch and accessibility

- Use comfortable touch targets; aim for approximately 48 dp for primary interactive targets where practical.
- Provide accessible labels for icon-only buttons.
- Ensure visible focus/pressed/selected/disabled states.
- Support Android back navigation and keyboard dismissal.
- Do not rely only on color to convey state.
- Respect font scaling and prevent clipped text.
- Maintain sufficient contrast for text and interactive controls.

---

## 11. Bottom sheets, dialogs, and overlays

- Use bottom sheets for contextual actions, advanced filters, and compact selections.
- Use dialogs for short, consequential confirmations—not for complex forms.
- Keep sheet heights appropriate to their content.
- Use a drag handle where supported by the project's sheet implementation.
- Ensure sheets respect safe areas and the on-screen keyboard.
- Make dismissal behaviour predictable.
- Avoid stacking multiple sheets or dialogs.
- Keep destructive actions visually distinct and require confirmation when data loss is possible.
- Do not create custom overlay infrastructure if the project already has a reliable solution.

---

## 12. Data visualization

Financial charts should help users understand patterns, not merely decorate the dashboard.

- Give every chart a clear title, period, and understandable unit.
- Use consistent income/expense semantics across charts.
- Keep axes, labels, legends, and tooltips readable on mobile.
- Avoid excessive data labels and overcrowded legends.
- Provide a useful empty state when there is insufficient data.
- Ensure chart colors work in both themes and are not the sole means of conveying meaning.
- Do not fabricate values or trends.
- Make chart interactions accessible and avoid requiring precision gestures for essential information.

---

## 13. Motion and feedback

- Use motion to communicate state changes, hierarchy, and continuity.
- Prefer short, subtle transitions.
- Keep animations interruptible and avoid delaying important actions.
- Do not animate every card or list item on every render.
- Provide immediate pressed feedback.
- Show progress for operations that take noticeable time.
- Use optimistic UI only when rollback and failure handling are implemented correctly.
- Respect reduced-motion preferences where supported by the app architecture.

---

## 14. Required screen states

Every data-driven screen and reusable data component must consider:

- Initial loading.
- Refreshing.
- Populated state.
- Empty state.
- No search results.
- No filter results.
- Error state.
- Offline state where relevant.
- Partial data or unavailable metadata.
- Disabled or unavailable actions.
- Long names, large amounts, and unusually large datasets.

Do not use a blank screen as an empty or error state. Explain what happened and provide a relevant next action where possible.

---

## 15. Writing and content rules

- Use concise, human, action-oriented language.
- Prefer familiar terms such as `"Payments"`, `"Income"`, `"Expenses"`, `"Category"`, and `"Merchant"`.
- Keep labels consistent throughout the app.
- Avoid ambiguous labels and unexplained abbreviations.
- Use explicit action verbs on buttons.
- Format dates, times, and currency consistently.
- Distinguish transaction date from import/creation date when both exist.
- Do not show raw bank narration as the primary merchant label when a reliable normalized merchant name is available; retain raw narration in the appropriate detail view.

---

## 16. Design tokens and documentation

Use centralized tokens for:

- Colors and semantic colors.
- Typography.
- Spacing.
- Radii.
- Borders.
- Elevation.
- Icon sizes.
- Component dimensions.
- Motion durations and easing.

When adding or changing a token:

1. Check whether an equivalent token already exists.
2. Reuse it if the meaning is the same.
3. Update the central token source rather than scattering literal values.
4. Verify both light and dark themes.
5. Update design documentation.

When implementing a component, document its purpose, variants, states, key props, and usage constraints in the project's design documentation where appropriate.

Do not create a second competing design system.

---

## 17. What not to do

Never:

- Redesign unrelated screens while implementing a focused request.
- Change transaction, categorization, tagging, or financial calculations as a side effect of visual work.
- Add a fourth bottom-navigation destination for Add payment.
- Add filters simply because they are technically possible.
- Put every filter permanently on a data-heavy screen.
- Use fake transaction data in production UI.
- Hardcode a small merchant list as the entire merchant-recognition strategy.
- Depend on network calls for core rendering.
- Display unverified brand logos.
- Use an LLM for routine local lookups when deterministic logic is sufficient.
- Introduce unnecessary dependencies or duplicate infrastructure.
- Use decorative buttons that do not perform an action.
- Ignore loading, empty, error, offline, or accessibility states.
- Replace established app patterns without explaining why.

---

## 18. Definition of done

A UI task is complete only when:

- The screen solves its intended user task clearly.
- It follows the existing Kharcha visual system.
- Related screens use consistent patterns.
- All visible controls work.
- Loading, empty, error, and edge states are handled.
- Long content and large datasets do not break the layout.
- Search and filters operate on the correct underlying data.
- The screen remains usable with the keyboard open and on common Android screen sizes.
- Light and dark themes are supported where the app supports them.
- No existing product behaviour has been unintentionally broken.
- Performance and accessibility have been considered.
- Relevant design documentation is updated.

---

## 19. Instructions

Before every UI/UX task, read this file and inspect the relevant implementation.

Treat these rules as persistent defaults, not as permission to make unrelated changes. Follow the user's explicit feature requirements while preserving the product principles here.

If a requirement is ambiguous, inspect the existing implementation and project documentation first. Ask a focused question only if the ambiguity materially affects the product behaviour or architecture.

For substantial redesigns, briefly state:

1. What currently exists.
2. What should change and why.
3. Which shared components or tokens will be reused.
4. Which screens and states are affected.
5. How existing behaviour will be preserved.

Then implement, test, and summarize the changes, including any known limitations.
