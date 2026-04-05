# 17eq — Claude Instructions

## Project Overview
Interactive visualizations for 17 equations. Each equation gets a Canvas 2D or Three.js visualization in `viz/eq##.js`, registered in `main.js`. Sketches live in `sketches/eq##.html` for exploration before finalizing.

## Workflow
- New equation visualizations start with a sketch (`sketches/eq##.html`) using the `eq-sketch` skill
- Finalized visualizations go in `viz/eq##.js` and are imported in `main.js`

## Code Style
- ES modules throughout; no CommonJS
- `const` over `let`; no `var`
- 2-space indentation
- No comments unless logic is non-obvious
- No emojis

## Git
- Commit only when explicitly asked
- Short, descriptive commit messages focused on the "why"
