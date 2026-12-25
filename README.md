<div align="center">
  <img src="resources/icon.png" alt="Botticelli Logo" width="200" height="200">
  <h1>🤖 Botticelli</h1>
  <p><strong>An environment to configure and deploy conversational agents</strong></p>
  
  [![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL%203.0-blue.svg)](https://opensource.org/licenses/AGPL-3.0)
  [![TypeScript](https://img.shields.io/badge/TypeScript-5.2.2-blue.svg)](https://www.typescriptlang.org/)
  [![React](https://img.shields.io/badge/React-18.2.0-blue.svg)](https://reactjs.org/)
  [![Electron](https://img.shields.io/badge/Electron-25.9.8-blue.svg)](https://www.electronjs.org/)
</div>

---

## 📖 About Botticelli

Botticelli is a sophisticated desktop application built with Electron, React, and TypeScript that provides a comprehensive environment for configuring, managing, and deploying conversational agents. Whether you're conducting research experiments, building AI assistants, or creating interactive simulations, Botticelli offers the tools you need to bring your conversational AI projects to life.

### ✨ Key Features

- **🤖 Multi-Agent Management**: Create and manage both artificial and human agents
- **🧪 Experiment Framework**: Design and run controlled experiments with multiple participants
- **💬 Interactive Conversations**: Real-time messaging and conversation management
- **🎯 Template System**: Reusable interaction and exchange templates
- **🎙️ Audio Support**: Voice transcription and audio message handling
- **🌍 Internationalization**: Multi-language support (English, French)
- **📊 Simulation Tools**: Create and run agent simulations
- **⚡ Trigger System**: Automated event-driven interactions
- **🔧 Settings Management**: Comprehensive configuration options

### 🏗️ Architecture

Botticelli is built with a modern tech stack:

- **Frontend**: React 18 with TypeScript, Material-UI Joy components
- **Backend**: Electron main process with TypeORM for data persistence
- **Database**: SQLite for local data storage
- **State Management**: Redux Toolkit with persistence
- **Audio Processing**: FFmpeg integration for audio handling
- **AI Integration**: OpenAI API support for AI-powered responses

## ⬇️ Download

Installers for macOS, Windows and Linux are attached to each
[release](https://github.com/juancarlosfarah/botticelli/releases).
[Installing Botticelli](docs/installing.md) explains which file to choose,
how to open it the first time, and how to set Botticelli up. The rest of this
page is about working on Botticelli itself.

## 🚀 Getting Started

### Prerequisites

- **Node.js** (v22.12 or higher)
- **Yarn** (v4.1.1 or higher)
- **Git**

### Installation

1. **Clone the repository**
   ```bash
   git clone --filter=blob:none https://github.com/juancarlosfarah/botticelli.git
   cd botticelli
   ```

   `--filter=blob:none` leaves out the files of earlier versions, mostly
   Yarn's packages, until a command such as `git log -p` needs them.

2. **Install dependencies**
   ```bash
   yarn install
   ```

3. **Start the development server**
   ```bash
   yarn dev
   ```

The application will open in a new Electron window. You'll be prompted to log in to access the main interface.

### 🛠️ Development

#### Available Scripts

```bash
# Development
yarn dev              # Start development server
yarn start            # Start production preview

# Building
yarn build            # Bundle the app into out/
yarn prepare:voice    # Put ffmpeg (and, with --whisper <path>, whisper-cli) in resources/bin
yarn build:win        # Build the Windows installer
yarn build:mac        # Build the macOS installers
yarn build:linux      # Build the Linux packages

# Code Quality
yarn lint             # Run ESLint
yarn format           # Format code with Prettier
yarn typecheck        # Run TypeScript type checking
```

Installers include the build machine's voice tools, so build each one on its
own platform, as the [build workflow](.github/workflows/build.yml) does for
every pull request and release. [Building and releasing](docs/releasing.md)
explains the workflow, signing and updates; [Installing](docs/installing.md)
is for people who use Botticelli.

#### Recommended IDE Setup

- [VSCode](https://code.visualstudio.com/) with the following extensions:
  - [ESLint](https://marketplace.visualstudio.com/items?itemName=dbaeumer.vscode-eslint)
  - [Prettier](https://marketplace.visualstudio.com/items?itemName=esbenp.prettier-vscode)
  - [TypeScript](https://marketplace.visualstudio.com/items?itemName=ms-vscode.vscode-typescript-next)

## 📁 Project Structure

```
botticelli/
├── src/
│   ├── main/                 # Electron main process
│   │   ├── channels/         # IPC communication channels
│   │   ├── entity/           # TypeORM database entities
│   │   └── utils/            # Main process utilities
│   ├── renderer/             # React frontend application
│   │   └── src/
│   │       ├── components/   # React components
│   │       ├── services/     # API services
│   │       └── store/        # Redux store
│   └── shared/               # Shared types and interfaces
├── resources/                # Application resources
└── scripts/                  # Build and release scripts
```

## 🎯 Core Concepts

### Agents
- **Artificial Agents**: AI-powered assistants, evaluators, and participants
- **Human Agents**: Human assistants and participants
- **Agent Types**: Different roles and capabilities for various use cases

### Experiments
- **Interaction Templates**: Reusable conversation patterns
- **Exchange Templates**: Structured conversation flows
- **Participant Management**: Assign agents to experiments

### Interactions
- **Real-time Messaging**: Live conversation capabilities
- **Audio Support**: Voice transcription and playback
- **Message History**: Persistent conversation storage

## 🤝 Contributing

Bug reports, questions and pull requests are welcome:
[CONTRIBUTING.md](CONTRIBUTING.md) explains how to set up, test and propose a
change. Please report security problems privately, as
[SECURITY.md](SECURITY.md) explains. [CHANGELOG.md](CHANGELOG.md) lists the
changes.

## 📚 Citing Botticelli

If you use Botticelli in your research, please cite it.
[CITATION.cff](CITATION.cff) holds the metadata, which GitHub's **Cite this
repository** button formats. Until the first release, add the commit you used,
as the [site](https://juancarlosfarah.github.io/botticelli/#cite) shows.
Releases will be archived on Zenodo, each with a DOI.

## 📄 License

Copyright © 2023–2026 the authors, that is, everyone who has contributed to
Botticelli. The Git history records who wrote what.

Botticelli is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License, version 3 only, as
published by the Free Software Foundation.

Botticelli is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR
A PARTICULAR PURPOSE. See the GNU Affero General Public License for more
details.

You should have received a copy of the GNU Affero General Public License
along with Botticelli, in [LICENSE](LICENSE). If not, see
<https://www.gnu.org/licenses/>.

Each source file names its copyright holder and its licence in two lines at
the top, in the [SPDX](https://spdx.dev/) format.

## 👥 Contributors

### Maintainers
- **Juan Carlos Farah** - [juancarlosfarah](https://github.com/juancarlosfarah)

### Contributors
<!-- Add contributors here as they contribute to the project -->

---

<div align="center">
  <p>Made with ❤️ and ☕️ in 🇨🇭.</p>
  <p>If you find Botticelli useful, please consider giving it a ⭐ on GitHub!</p>
</div>
