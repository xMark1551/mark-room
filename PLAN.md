# Mark Room (Cutroom) plan

## Current architecture
Electron desktop app. main.js: file dialogs and FFmpeg export. ai.js: AI providers. preload.js: bridge.
src/: React UI (App = editor, Preview, Script = AI writer). Data is kept in localStorage. No server, database or tests.

## Phases
1. Inspect and document: done
2. Architecture: move projects from localStorage to files, add a background job queue
3. Script writer: first version done
4. Providers: Gemini, OpenAI, Ollama for text. Image, video and audio adapters to do
5. Image and video generation (cloud APIs first), character library, storyboard
6. Voice (Piper or cloud TTS), music, audio sync
7. Timeline: drag and drop, multiple tracks, zoom, crop
8. AI auto edit and assistant that calls the app's own actions
9. Export: 720p/1080p/4K, 16:9, 1:1, progress, cancel, history
10. End-to-end testing
