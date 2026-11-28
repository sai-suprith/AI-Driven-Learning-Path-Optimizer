# AI-Driven Learning Path Optimizer (RAG + Performance Analytics)

An industrial-grade adaptive learning platform that diagnoses learner performance across **Python, Java, JavaScript, Machine Learning, and SQL**, retrieves curriculum knowledge via **Hybrid Vector + BM25 RAG**, and generates personalized multi-phase learning paths, study guides, and YouTube video recommendations using **Google Gemini LLM**.

## Key Features
- **Authentication & Persistent User Profiles**: `scrypt` password hashing + JWT auth (`POST /api/auth/register`, `POST /api/auth/login`). Every user's quiz history, mastery metrics, mock interviews, and AI roadmaps persist per account.
- **Zero-Setup Local DB + Optional PostgreSQL / MongoDB / Cloud DB**:
  - Runs out-of-the-box on any machine with **embedded SQLite (`node:sqlite`)** (`backend/data/learning_optimizer.sqlite`).
  - Automatically connects to **PostgreSQL** (`DATABASE_URL` or `DB_*`) and **MongoDB** (`MONGODB_URI`) whenever configured/running.
- **Hybrid RAG + Gemini LLM Engine**:
  - Indexes **221+ curriculum chunks** across 5 domains and `core-java-medium-phase` guides.
  - Combines **Pinecone + Gemini Embeddings** with **BM25 + Semantic Trigram + Reciprocal Rank Fusion (RRF)** and performance-gap boosting.
  - Generates structured multi-phase learning paths, deep-dive study guides, interactive RAG tutor answers, and YouTube tutorial recommendations.
- **Performance Telemetry Dashboard**: Chart.js domain accuracy, difficulty breakdown, learning velocity timeline, and weak-topic remediation.

## Quick Start (Clone from GitHub & Run Locally)

1. **Install dependencies**:
   ```powershell
   cd backend
   npm install
   cd ..\frontend\frontend1
   npm install
   ```

2. **Configure environment (optional)**:
   - Copy `backend\.env.example` to `backend\.env` (add `GEMINI_APIKEY`, `PINECONE_*`, `YOUTUBE_API_KEY`, or `DATABASE_URL` if desired; works out-of-the-box even without them).
   - Copy `frontend\frontend1\.env.example` to `frontend\frontend1\.env`.

3. **Run both servers**:
   - **Windows 1-Click**: Right-click `start.ps1` → *Run with PowerShell* (or run `.\start.ps1`).
   - **Or two terminals**:
     ```powershell
     # Terminal 1
     cd backend
     npm start

     # Terminal 2
     cd frontend\frontend1
     npm run dev
     ```
   Open **http://localhost:5173** and either create a new account or click **Launch Demo Workspace** (`demo@learnai.dev` / `Demo@1234`).

## Public Cloud Deployment (For Anywhere Access)
- **Database**: Create a free **Neon** or **Supabase** PostgreSQL database and set `DATABASE_URL` in `backend/.env`.
- **Backend**: Deploy `backend/` to Render, Railway, or Fly.io (`npm start`).
- **Frontend**: Deploy `frontend/frontend1/` to Vercel or Netlify with `VITE_API_URL=https://your-backend-url/api`.
