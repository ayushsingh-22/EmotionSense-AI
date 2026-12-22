<div align="center">

# 🌿 MindHaven

*A calm, private space to talk, reflect and take a moment for yourself.*<br/>
*(Formerly EmotionSense AI / MantrAI)*

<p>
<a href="https://nextjs.org/"><img src="https://img.shields.io/badge/Next.js-16-black?logo=next.js" alt="Next.js"/></a>
<a href="https://react.dev/"><img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React"/></a>
<a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-22-green?logo=node.js" alt="Node.js"/></a>
<a href="https://neon.tech/"><img src="https://img.shields.io/badge/PostgreSQL-Neon-336791?logo=postgresql" alt="PostgreSQL"/></a>
<img src="https://img.shields.io/badge/License-MIT-yellow" alt="License"/>
</p>

</div>

---

## Introduction

**People get support that fits how they feel right now, in under a minute.** After a quick check-in, MindHaven suggests up to three short activities, each with a plain-language reason. Users can talk to a caring AI companion by text or voice and look back on their emotional journey. Crisis help is always one tap away.

**How it works:** A gentle mood check-in drives personalised suggestions. These come from a curated library of breathing guides, meditations and calming sounds. Every conversation is quietly tagged with emotions, and these tags feed private journals, nightly AI reflections and insight charts. When someone says they are struggling, MindHaven puts helplines and grounding exercises first.

**Why it exists:** Many people want a low-pressure way to look after their mental wellbeing between, or instead of, formal care. MindHaven is built for that everyday need, with privacy, consent and safety at the centre. It is an AI companion, not a therapist.

---

## 📸 Showcase

### 🏠 Home & Suggestions

<table>
  <tr>
    <td align="center" width="33%"><a href="screenshot/welcome-dark.png"><img src="screenshot/welcome-dark.png" width="100%" alt="MindHaven welcome screen with a sunset landscape in dark mode"/></a></td>
    <td align="center" width="33%"><a href="screenshot/home-check-in.png"><img src="screenshot/home-check-in.png" width="100%" alt="Home with mood check-in"/></a></td>
    <td align="center" width="33%"><a href="screenshot/suggestions.png"><img src="screenshot/suggestions.png" width="100%" alt="Suggested activities with illustrated covers and reasons"/></a></td>
  </tr>
  <tr>
    <td align="center">🌙 <b>Welcome</b> · Dark mode</td>
    <td align="center">🏠 <b>Home</b> · Mood check-in</td>
    <td align="center">✨ <b>Suggestions</b> · Activities with a reason</td>
  </tr>
</table>

### 💬 Talk & Support

<table>
  <tr>
    <td align="center" width="33%"><a href="screenshot/talk.png"><img src="screenshot/talk.png" width="100%" alt="Talk with MindHaven"/></a></td>
    <td align="center" width="33%"><a href="screenshot/talk-voice.png"><img src="screenshot/talk-voice.png" width="100%" alt="Voice consent prompt"/></a></td>
    <td align="center" width="33%"><a href="screenshot/support.png"><img src="screenshot/support.png" width="100%" alt="Support when struggling"/></a></td>
  </tr>
  <tr>
    <td align="center">💬 <b>Talk</b> · Text and voice chat</td>
    <td align="center">🎙️ <b>Voice</b> · Consent before recording</td>
    <td align="center">🤝 <b>Support</b> · Helplines and breathing resets</td>
  </tr>
</table>

### 🪞 Reflect

<table>
  <tr>
    <td align="center" width="33%"><a href="screenshot/reflect-journal.png"><img src="screenshot/reflect-journal.png" width="100%" alt="Journal"/></a></td>
    <td align="center" width="33%"><a href="screenshot/reflect-calendar.png"><img src="screenshot/reflect-calendar.png" width="100%" alt="Journal calendar"/></a></td>
    <td align="center" width="33%"><a href="screenshot/reflect-insights.png"><img src="screenshot/reflect-insights.png" width="100%" alt="Insights"/></a></td>
  </tr>
  <tr>
    <td align="center">📔 <b>Journal</b> · Your own reflections</td>
    <td align="center">📅 <b>Calendar</b> · Find any day</td>
    <td align="center">📊 <b>Insights</b> · Emotional patterns</td>
  </tr>
</table>

---

## ✨ Features

The app is organised into five simple areas: **Home, Talk, Library, Reflect and You**.

### 🏠 Home — check in with yourself

- Choose how you feel from ten moods, plus your energy level and how much time you have
- An "I'm finding it hard to cope" option that leads straight to support
- Save a private check-in, or get suggestions right away

### ✨ Suggestions — what do I need right now?

- Up to **three activities** matched to your mood, energy, time of day and available minutes
- A short reason for each, such as *"Because you said you feel calm and it's morning"*
- Learns gently from your feedback. You can opt in to personalised suggestions that use your history, and clear that history at any time

### 💬 Talk — an empathetic AI companion

- **Text and voice** in a single conversation view, with replies that stream in as they are written
- Optional spoken replies, with voice processing used only after you give consent
- Responds in your language, with multilingual support
- Search, revisit or delete **past conversations**

### 📚 Library — take a moment

- Breathing guides (Box, 4‑7‑8), meditations and calming sounds (rain, pink noise and more)
- Filter by type and length, then play in the built-in player
- Rate how you felt before and after, and whether it helped

### 🪞 Reflect — look back

- **Mood check-in history** over any date range
- **Written journal** for your own private notes
- **Daily AI reflections**, generated each night from the day's conversations
- **Journal calendar** to find any day, and **Insights** to see emotional patterns over time

### 🛡️ Safety, privacy & you

- **Crisis support** with Tele-MANAS (14416 / 1‑800‑891‑4416) and Emergency (112), always visible
- **Emergency contact**, with optional email alerts that require explicit consent
- Secure accounts with email verification, password reset and password change
- **Download my data** and **delete account** at any time
- Accessibility preferences, plus light and **warm dark** themes, on responsive layouts from mobile to desktop

---

## 🛠 Built With

| Area | Technology |
| --- | --- |
| **Web app** | Next.js 16, React 19, TypeScript, Tailwind CSS, Radix UI |
| **API** | Node.js, Express |
| **Database** | PostgreSQL on Neon, with Prisma |
| **Conversation & reflections** | Google Gemini, with Groq LLaMA as a fallback |
| **Emotion tagging** | Custom BiLSTM model + HuggingFace DistilRoBERTa |
| **Voice** | Groq Whisper (speech-to-text); Google, Sarvam AI and Murf AI (text-to-speech) |
| **Hosting** | Vercel (web) · Render (API) |

---

## 🚀 Getting Started

**Prerequisites:** Node.js 22, a PostgreSQL database (Neon recommended), and API keys for Gemini and Groq.

```bash
# 1. Backend
cd backend
npm ci
cp .env.example .env          # add your database URL and API keys
npm run dev

# 2. Frontend (in a second terminal)
cd frontend
npm ci
cp .env.local.example .env.local   # point NEXT_PUBLIC_API_URL at your backend
npm run dev
```

Open <http://localhost:3000> to start.

For database setup, testing and deployment, see the guides below.

---

## 📁 Project Structure

```
EmotionSense-AI/
├── frontend/   # Next.js web app (Home, Talk, Library, Reflect, You)
├── backend/    # Express API: chat, voice, journals, suggestions, safety
├── prisma/     # Database schema and migrations
├── content/    # Activity library catalogue
└── docs/       # Development, deployment and operations guides
```

---

## 📚 Documentation

| Guide | What it covers |
| --- | --- |
| [Development](docs/DEVELOPMENT.md) | Local setup and the test database |
| [Deployment](docs/DEPLOYMENT_ENV.md) | Environment settings for hosting |
| [Operations](docs/OPERATIONS.md) | Email health and nightly jobs |
| [Content](docs/CONTENT.md) | Adding and managing library activities |
| [Frontend architecture](frontend/ARCHITECTURE.md) | How the web app is organised |
| [Backend](backend/README.md) | API overview |

---

## 🎯 Roadmap

- 📱 Android companion app
- 🌍 Wider language and cultural coverage
- 📊 Richer, more visual insights
- 🧘 A growing activity library

---

## 🤝 Contributing

1. Create a branch: `git checkout -b feature/your-feature`
2. Make your changes and run the tests in `backend` and `frontend`
3. Open a pull request with a clear description

---

## ⚠️ Disclaimer

MindHaven is an AI companion, **not a therapist** or a medical service. If you or someone else is in immediate danger, call **112**. In India, you can reach Tele-MANAS on **14416** for free, confidential support.

---

## 📄 License

MIT License. Free to use for educational purposes.

---

## 👨‍💻 Author

Created by **Ayush Singh**.

For questions, ideas or bug reports, please open an issue on GitHub.
