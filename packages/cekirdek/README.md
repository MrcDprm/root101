# @root101/cekirdek

English | [Türkçe](README.tr.md)

The shared core of two open-source course sites with step-by-step animated lessons, Root 101 and Minima 101. It holds the logic and draws nothing: each site brings its own drawings, colours and fonts.

## What is inside

- **Step engine:** a lesson is a timeline of steps. Each step patches the scene state, and the state at the end of every step is computed once, so going back or jumping to a step is a single lookup.
- **Transitions:** numbers move smoothly between two steps, other values switch halfway, and entities fade in and out.
- **Player logic:** play, pause, next, previous, jump to a step and keyboard shortcuts, as a pure reducer. With reduced motion turned on, steps change without animation.
- **Overlap checks:** shapes on screen as convex parts, a separating axis test, and a list of every overlapping pair and every shape outside the view. Sites use it in their tests so that no label, line or packet covers another.
- **Quiz logic:** multiple choice questions and a worked question that opens one step at a time.
- **Missing translation check:** compares a lesson's text file in another language with the main one and lists missing keys, list length differences and changed numbers.
- **React hooks:** `@root101/cekirdek/react` connects all of the above to components.

## Installation

```sh
npm install @root101/cekirdek
```

React is only needed for the hooks.

## Usage

```ts
import { resolveStates, type Timeline } from '@root101/cekirdek';

const timeline: Timeline = {
  initial: { packet: { kind: 'packet', t: 0 } },
  steps: [
    { id: 'send', duration: 1200, patch: { packet: { t: 1 } } },
    { id: 'arrive', patch: { packet: null } },
  ],
};

const states = resolveStates(timeline);
```

```tsx
import { useStepPlayer } from '@root101/cekirdek/react';

function Lesson({ timeline }: { timeline: Timeline }) {
  const { player, dispatch, frame, onKeyDown } = useStepPlayer(timeline);
  // frame is the scene at this moment; draw it in your own style.
}
```

```ts
import { findOverlaps, rectPolygon } from '@root101/cekirdek';

findOverlaps([
  { id: 'label-a', parts: [rectPolygon({ x: 0, y: 0, width: 80, height: 20 })] },
  { id: 'label-b', parts: [rectPolygon({ x: 60, y: 10, width: 80, height: 20 })] },
]);
// [['label-a', 'label-b']]
```

## License

MIT
