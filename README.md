# Usseewa — Ado · Karaoke

A browser karaoke player for **"Usseewa" by Ado**, with romaji lyrics synced to the official instrumental.

**▶ Live site:** https://skibidijype.github.io/usseewa-karaoke/

## Features
- Lyrics fill smoothly as they're sung, with a progress line under the current line
- Previous / current / next line on a dark glass card; the card jolts on "Ussee" lines
- Drifting crimson and blue sparks in the background
- **Lyrics** panel (button or `L`): every line with its time, click to jump
- Countdown dots before lines that follow a pause
- Plain HTML/CSS/JS, no build step

## Keyboard
| Key | Action |
| --- | --- |
| `Space` / `K` | Play / pause |
| `↑` / `↓` | Previous / next line |
| `←` / `→` | Back / forward 5 s |
| `L` | Show / hide all lyrics |
| `F` | Fullscreen |
| `-` / `=` | Shift all lyrics 0.1 s earlier / later |

## Run locally
Open `index.html` in a browser. Timings live in `lyrics.js` (LRC format).
