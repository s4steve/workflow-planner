# Workflow Planner

A local web app that helps business users decide whether a task should be automated with AI or a simpler non-AI approach — and then generates a concrete project plan for implementing it.

## How it works

1. **Describe your task** — fill in a short form covering what you want to automate, how often it runs, who will maintain it, data sensitivity, and tools you already use.
2. **Answer follow-up questions** — the app asks targeted clarifying questions one at a time until it has enough context.
3. **Get a project plan** — the app produces a full implementation plan including recommended tools, access and credential requirements, stakeholder conversations to have, and step-by-step implementation milestones.

The recommendation covers both paths:
- **Use AI** — with specific AI tools, supporting infrastructure, and rollout steps
- **Non-AI** — with concrete alternatives (Zapier, Power Automate, SQL, Excel, etc.) and how they connect

## Architecture

```
Browser (React SPA)
      ↓ /api/*
Vite dev proxy → Express server :3001
                        ↓
                  reads .env for API key
                        ↓
                  LLM provider API
```

Your API key is stored in a local `.env` file and never sent to the browser. The Express proxy is the only process that touches it.

## Requirements

- Node.js 18 or later
- An API key from one of the supported LLM providers:
  - [Anthropic (Claude)](https://console.anthropic.com/)
  - [OpenAI (GPT)](https://platform.openai.com/api-keys)
  - [Google (Gemini)](https://aistudio.google.com/apikey)

## Installation

```bash
git clone https://github.com/s4steve/workflow-planner.git
cd workflow-planner
npm install
```

## Running the app

```bash
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173) in your browser.

On first launch you will be prompted to select your LLM provider and enter your API key. The key is saved to a local `.env` file (readable only by your user account) and persists between sessions. You can change it at any time using the **Change API key** link in the app header.

## API key setup

### Anthropic (Claude)
1. Sign in at [console.anthropic.com](https://console.anthropic.com/)
2. Go to **API Keys** and create a new key
3. Select **Anthropic (Claude)** in the app and paste the key

### OpenAI (GPT)
1. Sign in at [platform.openai.com](https://platform.openai.com/)
2. Go to **API Keys** and create a new secret key
3. Select **OpenAI (GPT)** in the app and paste the key
4. Note: GPT-4o requires a paid OpenAI account

### Google (Gemini)
1. Sign in at [aistudio.google.com](https://aistudio.google.com/)
2. Click **Get API key** and create a new key
3. Select **Google (Gemini)** in the app and paste the key

## Security

- Your API key is stored in `.env` with `600` permissions (owner read/write only)
- `.env` is listed in `.gitignore` and will never be committed
- The Express server restricts CORS to `localhost` only — the API key cannot be accessed from external origins
- The key is never sent to the browser; all LLM calls are proxied through the local server

## Production build

To run without the Vite dev server (e.g. as a single persistent local process):

```bash
npm run build
npm start
```

Express will serve the built static files and handle `/api` routes on port 3001. Open [http://localhost:3001](http://localhost:3001).
