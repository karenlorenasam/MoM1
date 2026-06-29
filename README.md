# MCC-MRF Innovation Park Visitor Entry Management System (VEMS)

A modern, responsive full-stack web application designed for managing visitor entries and gate passes at MCC-MRF Innovation Park. Built with React (Frontend), Node.js/Express (Backend), and MySQL (Database).

---

## Features

1. **Modern Dashboard UI**: Curated color palette (Navy Blue, Gold, Slate Gray) with smooth animations, hover effects, and responsive cards.
2. **Real-time Occupancy Metrics**: Instantly tracking:
   - **Total Visitors**: Lifetime log counts.
   - **Currently Inside**: Active visitors on campus (whose checkout times are empty).
   - **Checked Out**: Logged departures.
   - **Today's Entries**: Visitors arriving on the current calendar date.
3. **Smart Visitor Pass Form**:
   - Conditional inputs for Vehicle Details (shows registration inputs only when Car or Bike is selected).
   - Generates a secure, unique alphanumeric Visitor Pass ID: `MCC-YYYYMMDD-XXXX`.
   - Pre-fills current date and time by default.
4. **Complete CRUD Functionality**:
   - Add new visitor logs.
   - Edit host, contact, vehicle, and remarks fields.
   - Custom Confirmation Modal before deleting entries.
   - Single-click "Check Out" shortcut action to instantly log the departure time.
5. **Robust Filtering & Multi-Search**:
   - Filter logs by Name, Phone Number, Vehicle License Number, or Gate Pass ID.
   - Date picker filter to isolate entries from a specific date.
6. **Resilient Database Architecture**:
   - Integrates with a local MySQL instance using environment configurations.
   - **Zero-Config Preview Fallback**: If MySQL is not running or credentials are not yet configured, the Express server will alert the console and gracefully switch to an in-memory database seeded with sample records. This enables previewing all CRUD features immediately.

---

## Directory Structure

```
anti_gravity/
├── client/                     # Vite + React.js Frontend
│   ├── public/                 # Static asset public directory
│   ├── src/
│   │   ├── components/         # Reusable presentation views
│   │   │   ├── Navbar.jsx      # Navigation header
│   │   │   ├── Hero.jsx        # Branding banner
│   │   │   ├── DashboardCards.jsx # Metrics panel counters
│   │   │   ├── VisitorForm.jsx # Add/Edit validator form
│   │   │   ├── VisitorTable.jsx # Data grid log
│   │   │   ├── Toast.jsx       # Alert popups
│   │   │   └── Footer.jsx      # Sticky page footer
│   │   ├── pages/              # Routed pages
│   │   │   ├── LandingPage.jsx # Home intro & info cards
│   │   │   └── DashboardPage.jsx # Main CRUD console
│   │   ├── services/
│   │   │   └── api.js          # Axios endpoints mapping
│   │   ├── App.jsx             # React parent routing entry
│   │   ├── index.css           # Core styling tokens & animations
│   │   └── main.jsx            # DOM mounting
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/                     # Express.js API Backend
│   ├── config/
│   │   └── db.js               # MySQL wrapper & mock fallback coordinator
│   ├── controllers/
│   │   └── visitorController.js # CRUD controller operations
│   ├── routes/
│   │   └── visitorRoutes.js    # Express route endpoints
│   ├── .env                    # Environment credentials
│   ├── package.json
│   └── server.js               # Backend launcher
├── database.sql                # MySQL schema definitions
└── README.md                   # System documentation
```

---

## Prerequisites

Ensure you have the following installed on your system:
- **Node.js** (v16.0.0 or higher) & **npm** (v7.0.0 or higher).
- **MySQL Server** (optional; the app falls back to a mock db if not running).

---

## Setup Instructions

### 1. Database Setup (MySQL)
If you have a MySQL server running, execute the SQL schema:
1. Log into your MySQL CLI or tool:
   ```bash
   mysql -u root -p
   ```
2. Run the database script:
   ```sql
   SOURCE database.sql;
   ```
This creates the database `mcc_mrf_entry_system` and the `visitor_entries` table.

### 2. Backend API Setup
1. Open your terminal and navigate to the `server` directory:
   ```bash
   cd server
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Open `server/.env` and configure your database parameters (host, user, password, port, etc.) if they differ from the defaults:
   ```env
   PORT=5001
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=yourpassword
   DB_NAME=mcc_mrf_entry_system
   DB_PORT=3306
   ```
4. Start the Express server in development mode (launches with `nodemon` auto-restarts):
   ```bash
   npm run dev
   ```
   *You should see output indicating whether the app connected to your MySQL instance or fell back to the Mock Database.*

### 3. Frontend App Setup
1. Open a new terminal window and navigate to the `client` directory:
   ```bash
   cd client
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
3. Start the Vite React development server:
   ```bash
   npm run dev
   ```
4. Open your browser and navigate to the local URL (usually `http://localhost:3000`).

---

## Tech Stack Highlights

- **Frontend Framework**: React.js with functional components, `useState`, `useEffect`, and `useCallback` hooks.
- **Client Networking**: Axios with custom instances and error interceptors.
- **Backend API**: Express.js featuring routing, controllers, JSON body parsers, CORS middleware, and custom global error boundaries.
- **Styling**: Vanilla CSS3 custom utility variables, HSL-tailored colors, and keyframe animations. Uses inline SVG vectors for icons to support zero external package dependencies.
