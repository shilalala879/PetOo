# 🐾 PetOo — Your Complete Pet Care Companion

<p align="center">
  <img src="YOUR_BANNER_IMAGE_URL" alt="PetOo Banner" width="100%" />
</p>

<h3 align="center">Care. Connect. Love.</h3>

<p align="center">
  An intelligent, all-in-one pet care platform designed to make every pet's life happier, healthier and easier.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-Live-brightgreen?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Platform-Web-blue?style=for-the-badge" />
  <img src="https://img.shields.io/badge/AI-Powered-purple?style=for-the-badge" />
</p>

<p align="center">
  <a href="https://pet-oo.vercel.app">🌐 Live Demo</a> •
  <a href="#features">Features</a> •
  <a href="#technology-stack">Tech Stack</a> •
  <a href="#getting-started">Installation</a>
</p>

---

## 🌟 About PetOo

**PetOo** is an AI-powered pet care ecosystem that brings pet owners, veterinarians and pet-care businesses together in one platform.

Whether you have a dog, cat, bird, fish, rabbit, turtle or reptile, PetOo helps you organise daily care, monitor health, discover veterinary services and make informed pet-care decisions.

Our goal is simple: make quality pet care more accessible, organised and intelligent.

## ✨ Features

### 🐶 Comprehensive Pet Management
- Create and manage individual pet profiles.
- Support for multiple pet species.
- Organise important pet information.
- Maintain pet health and care records.

### 🤖 AI Pet Assistant
- AI-powered pet-care conversations.
- Multi-species pet assistance.
- Helpful guidance for everyday pet-care questions.
- Personalised assistance based on pet information.

### 📅 Smart Care Planner
- Organise feeding schedules.
- Manage grooming routines.
- Track vaccination reminders.
- Plan daily pet-care activities.

### 🩺 Veterinary Portal
- Veterinarian registration and verification.
- Manage professional profiles.
- View authorised patient information.
- Manage appointments and consultation records.
- Maintain clinical notes and prescriptions.

### 📍 Discover Pet Services
- Discover nearby veterinary professionals.
- Explore pet-care businesses.
- Location-based service discovery.
- Google Maps integration.

### 👥 Multiple User Workspaces
- Pet Owner Dashboard
- Veterinarian Dashboard
- Pet Business Dashboard
- Admin Dashboard

## 🖥️ Application Preview

<p align="center">
  <img src="YOUR_LANDING_PAGE_SCREENSHOT_URL" width="90%" alt="PetOo Landing Page" />
</p>

<p align="center"><b>PetOo — A smarter way to care for your pets.</b></p>

<!-- Add more screenshots of the owner, veterinarian and admin dashboards here. -->

## 🛠️ Technology Stack

| Technology | Purpose |
|---|---|
| React | Frontend development |
| TypeScript | Type-safe development |
| Vite | Development and build tooling |
| Node.js | Backend runtime |
| Express.js | Backend API |
| Firebase Authentication | User authentication |
| Supabase PostgreSQL | Main application database |
| Supabase Storage | Pet media storage |
| Google Gemini AI | AI Pet Assistant |
| Google Maps API | Location-based services |
| Vercel | Deployment |

## 🏗️ Architecture

```text
                 PETOO
                   |
          React + TypeScript
                   |
             Express API
                   |
       +-----------+-----------+
       |           |           |
    Firebase    Supabase     Gemini
      Auth      PostgreSQL     AI
                  |
            Supabase Storage
                   |
              Vercel Hosting
```

## 🚀 Getting Started

### Prerequisites

Make sure you have:

- Node.js installed.
- Git installed.
- A Firebase project.
- A Supabase project.
- A Gemini API key.
- A Google Maps API key (for map features).

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

### 2. Open the project

```bash
cd PetOo
```

### 3. Install dependencies

```bash
npm install
```

### 4. Configure environment variables

Create a `.env` file and configure the required variables.

```env
DATABASE_URL=
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
GEMINI_API_KEY=
VITE_GOOGLE_MAPS_API_KEY=
VITE_GOOGLE_MAPS_MAP_ID=
```

Configure Firebase authentication using the Firebase configuration already required by the project.

**Important:** Never commit your `.env` file, database passwords, service-role keys or private API credentials to GitHub.

### 5. Run the application

```bash
npm run dev
```

### 6. Build for production

```bash
npm run build
```

## 🎨 Design Philosophy

PetOo uses a warm, earthy visual identity to create a welcoming experience.

- Forest green and natural earthy tones.
- Warm cream and beige surfaces.
- Elegant typography.
- Photo-focused pet experiences.
- Responsive layouts.
- Light and dark themes.

## 🔐 Security

- Firebase-based authentication.
- Server-side handling of private API credentials.
- Supabase Row Level Security where configured.
- Role-based application access.
- Protected application routes.

## 🌍 Live Application

<p align="center">
  <a href="https://pet-oo.vercel.app">
    <img src="https://img.shields.io/badge/Visit-PetOo%20Live%20Application-8B5E3C?style=for-the-badge&logo=vercel&logoColor=white" />
  </a>
</p>

**Live URL:** https://pet-oo.vercel.app

## 🔮 Future Vision

PetOo aims to continue improving pet care through:

- More intelligent pet-care recommendations.
- Enhanced health tracking.
- Expanded veterinary connectivity.
- Better pet-care business discovery.
- More personalised multi-species experiences.

## 👩‍💻 Developer

**Nidhi Kumari**

AI & ML Enthusiast | Python & Java Developer | Future Software Engineer

Building technology-driven solutions that make everyday life better.

---

<p align="center">
  Made with ❤️ and a love for animals.
</p>

<p align="center">
  🐾 <b>PetOo — Every Pet Matters.</b> 🐾
</p>
