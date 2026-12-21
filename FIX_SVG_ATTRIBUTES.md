# SVG Attribute Fix in AdSlot.tsx

## Issue
Build error: `Expected '</', got 'numeric literal'`
- Location: `./app/_components/publicite/AdSlot.tsx:186:26`
- Cause: SVG `<line>` element had bare numeric literals without JSX curly braces:
  ```jsx
  <line x1=19 y1=5 x2=5 y2=19 />
  ```

## Fix
Changed line 186 from:
```jsx
<line x1=19 y1=5 x2=5 y2=19 />
```
to:
```jsx
<line x1={19} y1={5} x2={5} y2={19} />
```

## Root Cause
In JSX, attribute values must be either:
- Curly-braced expressions: `{19}`
- Quoted strings: `"19"`

Bare numeric literals like `x1=19` are not valid JSX and cause a parsing error.

## Verification
Both SVG line elements in the file now use consistent JSX attribute syntax:
- Line 185: `<line x1={5} y1={19} x2={19} y2={5} />` (was correct)
- Line 186: `<line x1={19} y1={5} x2={5} y2={19} />` (fixed)