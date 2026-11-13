# DASURECO Solar Business Unit (SBU) Operations & Monitoring System

A centralized operations, technical, financial, and institutional management platform built specifically for **Davao del Sur Electric Cooperative, Inc. (DASURECO)** under the National Electrification Administration (NEA) framework.

---

## 🌟 Architecture Overview

```text
┌─────────────────────────────────────────────────────────────┐
│             Modern React 19 + TypeScript Frontend           │
│  - Collapsible Sidebar with DASURECO SBU Official Emblem    │
│  - Recharts for 12-Month & 3-Year Comparative Visualizations│
│  - Tailwind CSS Glassmorphic Dark UI                        │
│  - Port: http://localhost:3000                              │
└──────────────────────────────┬──────────────────────────────┘
                               │ JSON REST API
┌──────────────────────────────▼──────────────────────────────┐
│                  High-Performance Rust Backend              │
│  - Built with Axum 0.8, Tokio Async Runtime, Serde          │
│  - Dynamic multi-year collection efficiency aggregation     │
│  - Real-time technical incident ticketing & MCO tagging     │
│  - Port: http://localhost:8080                              │
└─────────────────────────────────────────────────────────────┘
```

---

## 📑 Module Hierarchy & Features

### 1. Executive Dashboard (Home View upon Login)
* **Top KPI Cards:**
  * Total Collection Efficiency (interactive sparkline, project-level filtering)
  * Total Active Projects (installed capacity in kWp)
  * Total Active Agents (supervisory audit counters)
  * Total Active MCOs (Member-Consumer-Owners count)
* **Technical Action Alert Banner:**
  * Total Unattended Service Memos
  * Total Unvisited Agents
  * Total Dormant Accounts
* **12-Month Rolling Trend Graph:** Comparative analysis vs NEA 90% benchmark
* **Active Solar Installations Snapshot**

### 2. Technical Module
* **Top Warning Counters (on load):**
  * Total Unattended Service Memos
  * Total Unvisited Agents
  * Total Dormant Accounts
* **Service Memos & Incident Reporting:**
  * Log new incidents, set severity (High/Med/Low), assign technicians
  * Toggle "Attended" vs "Unattended" status with resolution notes
* **Schedule of Travels:**
  * Track itineraries, destinations, barangay routes, and mission objectives
* **Barangay Visit Monitoring:**
  * Log supervisory site visits, MCOs visited, and key findings
* **MCO Account Status Tagging:**
  * Tag individual accounts as **Active** or **Dormant**
  * Group and filter per Project Batch (Batch 1, Batch 2, Batch 3)

### 3. Financial Module
* **Monthly Financial Reports:**
  * Income Statement, Balance Sheet, Cash Flows Statement
  * Multi-period view: **Past 3 Years (FY 2024–2026)** and **Past 12 Months breakdown**
  * Visual comparative bar and line charts for revenue, OpEx, and operating surplus
* **Collection Efficiency Analytics:**
  * Performance breakdown **Per Project Batch**
  * Performance breakdown **Per Area / Barangay** grouped by Project Batch
  * System-wide Overall Collection Efficiency gauge
  * Dual comparative graphs: 12-month rolling trend and 3-year performance

### 4. Institutional Module
* **Committee Members & SBU Coordinators:** Full leadership and field staff directory
* **Interactive Organizational Chart:** Visual hierarchy from BOD and GM down to field agents
* **Document Repository:**
  * Operational Highlights & Milestones
  * Minutes of the Meeting (MOM Archive)
  * Policies and Technical SOP Manuals
  * DASURECO Board Resolutions
  * NEA Regulatory Approvals & Subsidies

### 5. General Module
* **History of Projects (Master Portfolio):**
  * Project Name, Location / Barangay, Capacity (kWp), Implementation Date, Batch, Status
  * Modal form to register new solar microgrids and SHS clusters

---

## 🚀 Running on Localhost

### 1. Run the Rust Backend Engine
```powershell
cd sbu-backend
cargo run
# Starts on http://127.0.0.1:8080
```

### 2. Run the Frontend Web Application
```powershell
cd frontend
npm run dev
# Starts on http://localhost:3000
```

Or double-click `start.bat` from the root folder to start both simultaneously.
