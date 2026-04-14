# Gym AI Trainer — Zero to Hero 🏋️

AI-powered personal fitness trainer web app built with Node.js, Express, and SQLite. Features include AI chat coaching, fitness quizzes, BMI tracking, workout records, streak tracking, medals, and an admin dashboard.

---

## Prerequisites

| Tool | Version | Required |
|------|---------|----------|
| **Node.js** | 20+ | Yes |
| **npm** | 9+ (ships with Node) | Yes |
| **Git** | Any | Yes |
| **GitHub CLI (`gh`)** | Any | Optional — needed for AI chat feature |
| **Docker** | Any | Optional — for containerized deployment |

### AI Chat (Optional)

The AI chat feature uses the **GitHub Models API** (`gpt-4o-mini`). To enable it, provide a GitHub token via **one** of these methods:

1. **GitHub CLI** — Install [GitHub CLI](https://cli.github.com/) and run `gh auth login`. The app auto-detects the token.
2. **Environment variable** — Set `GITHUB_TOKEN` in your `.env` file (see below).

> Without a token, the chat will fall back to offline preset responses.

---

## Quick Start

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd gym
```

### 2. Install dependencies

```bash
npm install
```

### 3. Create a `.env` file (optional)

```bash
# .env
PORT=3000
NODE_ENV=development
SESSION_SECRET=your-random-secret-here
GITHUB_TOKEN=your-github-token       # optional, for AI chat
```

> If no `.env` is provided, the app uses sensible defaults (port 3000, dev mode).

### 4. Start the application

```bash
npm start
```

The app will be available at **http://localhost:3000**.

---

## Running with Docker

```bash
# Build and start
docker compose up --build -d

# View logs
docker compose logs -f

# Stop
docker compose down
```

The containerized app runs on port **3000** with persistent volumes for the database and logs.

---

## Running with PM2 (Production)

```bash
npm install -g pm2

# Start
pm2 start ecosystem.config.js --env production

# Monitor
pm2 monit

# Stop
pm2 stop fitcoach-ai
```

---

## Running Tests

```bash
npm test
```

Tests are located in the `tests/` directory and run with Jest.

---

## Project Structure

```
├── server.js            # Express app entry point
├── db.js                # SQLite database (sql.js, file-based)
├── routes/              # API route handlers
│   ├── auth.js          #   Authentication (register/login/2FA)
│   ├── chat.js          #   AI chat with GitHub Models API
│   ├── quiz.js          #   Fitness quizzes
│   ├── bmi.js           #   BMI calculator
│   ├── records.js       #   Workout records
│   ├── progress.js      #   Progress tracking
│   ├── streaks.js       #   Daily streak tracking
│   ├── medals.js        #   Achievement medals
│   ├── profile.js       #   User profile management
│   ├── templates.js     #   Workout templates
│   ├── export.js        #   Data export
│   └── admin.js         #   Admin dashboard
├── public/              # Frontend (static HTML/CSS/JS)
│   ├── index.html       #   Landing page
│   ├── login.html       #   Login / Register
│   ├── dashboard.html   #   User dashboard
│   ├── chat.html        #   AI chat interface
│   ├── css/style.css    #   Styles
│   └── js/              #   Client-side scripts
├── tests/               # Jest test suite
├── logs/                # Error & PM2 logs
├── Dockerfile           # Docker image (Node 20 Alpine)
├── docker-compose.yml   # Docker Compose config
└── ecosystem.config.js  # PM2 config
```

---

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | Server port |
| `NODE_ENV` | `development` | `development` or `production` |
| `SESSION_SECRET` | auto-generated | Secret for session cookies |
| `GITHUB_TOKEN` | — | GitHub token for AI chat (or use `gh` CLI) |

---

## License

This project is for personal/educational use.
