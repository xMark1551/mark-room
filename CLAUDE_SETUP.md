# Use your Claude plan with Mark Room
Mark Room does not log in to Claude. Your own Claude Code or Claude Desktop (signed in to your plan) controls it through a local tool server.
1. Install Node.js, Claude Code or Claude Desktop, and sign in there.
2. pnpm start, open Assistant, click "Allow Claude to connect".
On Windows, "Open Claude Code" does steps 2 and 3 for Claude Code: it opens Claude Code, which signs you in through your browser (type /login if it does not ask).
3. Claude Code: run the shown command once. Claude Desktop: add the shown config and restart it.
4. Import your pictures, videos and sounds, then ask Claude: "Create a funny 2-minute cartoon script about a lazy superhero and set up the timeline."
Claude cannot draw or animate characters, make voices, delete files or run commands through these tools. Run from source (pnpm start); the packaged build is not set up for this.
