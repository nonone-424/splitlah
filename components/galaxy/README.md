# UIverse Galaxy components for SplitLah

This directory is the project's local adapter for [UIverse Galaxy](https://github.com/uiverse-io/galaxy). Galaxy is an MIT-licensed collection of individual snippets, not an npm runtime package. Import only the elements needed by a screen.

## Included
- `GalaxySpinner`: compact, accessible React loading indicator adapted from [AHMED-MIT's loader](https://github.com/uiverse-io/galaxy/blob/main/loaders/AHMED-MIT_curly-rabbit-4.html). Uses CSS modules, inherits text color and honors reduced-motion preferences.

```tsx
import { GalaxySpinner } from "../components/galaxy";

<GalaxySpinner label="Reading receipt" />
```

Nothing is rendered until imported by an actual screen. No dependency or backend change is required.

## Add another component
1. Browse [Uiverse.io](https://uiverse.io) or the [Galaxy source folders](https://github.com/uiverse-io/galaxy) for the desired element (buttons, cards, inputs, loaders, checkboxes, switches, forms, tooltips).
2. Confirm the source and author. Copy only the chosen snippet; retain its attribution and the MIT notice.
3. Translate markup to React/TypeScript, use a local CSS module, and export the component from `index.ts`. Adapt sizing and colors to SplitLah's existing mobile design.
4. Use native semantic controls, keyboard/focus and disabled states where relevant. Scope all styles to the component; avoid global selectors, unnecessary dependencies and layout-affecting animations.
5. Run the project's typecheck and build. Verify the mobile UI and that existing billing behavior remains unchanged.

The source library stays upstream and can be consulted on demand. See LICENSE for licensing.
