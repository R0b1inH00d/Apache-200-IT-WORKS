# Local AI Coding Assistant

A lightweight AI-powered coding assistant that connects a browser extension to Claude Code through a locally hosted Node.js server.

The project allows you to send programming questions from supported coding platforms to an AI model, generate solutions in your preferred programming language, and retrieve the generated answers locally.

## Features

- **AI Integration:** Uses Claude Code with an API-compatible provider through AgentRouter.
- **Local Server:** Runs a lightweight Express server on your machine.
- **Browser Extension:** Extracts programming questions directly from supported coding platforms.
- **Multiple Languages:** Supports Python, C, C++, and Java.
- **Automatic File Management:** Saves generated answers in a local workspace.
- **Latest File Detection:** Identifies the most recently modified answer instead of relying on fixed filenames.
- **Lightweight:** Built with Node.js and Express.

## Architecture

```text
       Browser / Coding Platform
                  |
                  v
          Browser Extension
                  |
                  v
         Local Express Server
            localhost:3000
                  |
                  v
             Claude Code
                  |
                  v
              AgentRouter
                  |
                  v
               AI Model
                  |
                  v
          Local Workspace
                  |
                  v
          Generated Answer
```

## Requirements

- Windows 10/11
- Node.js and npm
- Claude Code CLI
- AgentRouter account and API token
- Supported browser with the project extension

## Installation

### 1. Install Node.js

Download and install Node.js:

https://nodejs.org/

Verify the installation:

```powershell
node --version
npm --version
```

### 2. Install Claude Code

Install Claude Code globally:

```powershell
npm install -g @anthropic-ai/claude-code
```

Verify the installation:

```powershell
claude --version
```

### 3. Configure AgentRouter

Create an account at:

https://agentrouter.org/register?aff=9eMG

Generate an API token from your account.

Create or edit the Claude Code configuration file:

```text
%USERPROFILE%\.claude\settings.json
```

Add the following configuration while preserving any existing settings:

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "https://agentrouter.org",
    "ANTHROPIC_AUTH_TOKEN": "YOUR_AGENTROUTER_API_TOKEN",
    "ANTHROPIC_MODEL": "deepseek-v4.1-flash"
  }
}
```

Replace `YOUR_AGENTROUTER_API_TOKEN` with your actual API token.

**Important:** Never upload this configuration file or your API token to GitHub.

### 4. Initialize Claude Code

Open PowerShell and run:

```powershell
claude
```

Follow the initial setup instructions, trust the appropriate working directory, and exit Claude Code.

This ensures the CLI is initialized before starting the server.

## Server Setup

### 1. Create the project directory

Create a directory named `AI-WORK` inside your Music folder.

The directory structure should look like this:

```text
AI-WORK/
│
├── server.js
│
└── workspace/
```

The `workspace` directory stores generated answer files.

### 2. Configure server.js

Open `server.js` and verify the following settings:

- **Workspace Directory:** Set the location where generated files should be stored. By default, the project uses the `AI-WORK` directory under the current Windows user's Music folder.
- **Claude Executable:** Configure the correct path to your Claude Code executable.

A typical Windows installation may use:

```text
C:/Users/<username>/.local/bin/claude.exe
```

Your actual installation path may differ. Verify it using:

```powershell
Get-Command claude
```

Use the executable path returned by your installation.

### 3. Start the server

Open PowerShell inside the `AI-WORK` directory.

Run:

```powershell
node .\server.js
```

The local server should now be available at:

```text
http://127.0.0.1:3000
```

## Browser Extension Setup

1. Install or load the provided browser extension.
2. Make sure the local Node.js server is running.
3. Open a supported coding platform.
4. Select the required programming language.
5. Use the extension to submit the programming question.
6. Retrieve the generated answer through the local server.

Supported languages:

- Python
- C
- C++
- Java

## Security and Privacy

This project is designed to run locally.

A few important precautions:

- Keep your AgentRouter API token private.
- Never commit `.claude/settings.json`.
- Do not expose the local server directly to the internet.
- Keep the server bound to `127.0.0.1`.
- Avoid publishing personal Windows usernames or absolute directory paths.
- Do not commit generated answers, temporary files, logs, or personal configuration.
- Review the browser extension permissions before installing it.

**Note:** Programming questions submitted to an external AI provider are processed according to that provider's policies. Local hosting of the server does not mean all processing stays on your machine.

## Project Structure

```text
AI-WORK/
│
├── server.js
│
└── workspace/
    └── Generated answer files
```

## Technologies Used

- Node.js
- Express.js
- Claude Code
- AgentRouter
- JavaScript
- Browser Extension APIs

## Disclaimer

This project is intended for educational and personal development purposes.

Users are responsible for complying with the terms of service and rules of any coding platform on which they use the extension.

---

**Built for local AI-assisted development.**