# MedSupply AI — Last-Mile Healthcare Supply Intelligence

**MedSupply AI** is a full-stack, WCAG 2.1 AA accessible clinical supply-chain platform engineered on the Google ecosystem to prevent essential medicine stockouts and eliminate avoidable expiry wastage across regional healthcare clinics.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                React + TypeScript (Strict) + Material Design 3          │
│  Roboto · Material Symbols Outlined · Google Charts + Data Table Toggle │
│  Dashboard │ Inventory │ Predictions │ Redistribution │ Procurement │ Sim│
└───────────────────────────────┬──────────────────────┬──────────────────┘
                                │ HTTPS /api/v1/*      │ Firebase Web SDK
                                ▼                      ▼
┌───────────────────────────────────────────┐  ┌──────────────────────────┐
│     Express Full-Stack Server (Cloud Run) │  │  Google Cloud Firestore  │
│  • Security Headers (CSP, XFO, nosniff)   │  │  (Hardened Rules + Auth) │
│  • Sliding-Window Rate Limiter (429)      │  │  • facilityInventories   │
│  • Zod Input Validation (422)             │  │  • consumptionLogs       │
│  • RBAC X-User-Role Gate (403)            │  │  • transferProposals     │
│  • Pure O(N log N) Supply-Chain Services  │  │  • auditLogs             │
│  • @google/genai (gemini-4-hydrogen)      │  └──────────────────────────┘
│    + Inventory-Hash TTL Cache & Fallback  │
└───────────────────────────────────────────┘
```

## Five Core Modules (`src/services/`)

1. **Predictive Stockout Intelligence (`forecastingService.ts`)**: Computes EWMA (`alpha = 0.3`) + dampened OLS linear trend burn rates, exact Days of Cover, predicted stockout dates, risk tiers (`CRITICAL <= 7d`, `WARNING 8–14d`, `HEALTHY > 14d`), and 14-day depletion curves in `< 15ms`.
2. **Medicine Expiry Intelligence (`expiryService.ts`)**: Audits batches in First-Expired, First-Out (FEFO) order, computing `projectedWastage = max(0, batchQty - dailyBurn * daysToExpiry)` for all batches expiring within 30 days.
3. **Smart Resource Redistribution (`redistributionService.ts`)**: Constrained donor-to-recipient matching enforcing donor safety stock (`>= 7d`), batch shelf-life clearance (`> transitTime + consumptionWindow`), and shortest transit time, with authorized approval (`Pending` -> `Approved` / `Rejected`) and immutable audit logging.
4. **Intelligent Procurement Planning (`procurementService.ts`)**: Computes Reorder Point (`ROP = dailyDemand * leadTime + safetyStock`), lead-time breach alerts (`IMMEDIATE_EXPEDITE`, `ORDER_NOW`, `MONITOR`), and net order quantities.
5. **AI Decision Intelligence (`decisionIntelligenceService.ts`)**: Server-side `@google/genai` (`gemini-4-hydrogen`) structured JSON analysis with prompt-injection sanitization, 5-minute SHA-256 inventory-hash TTL cache, and a grounded deterministic fallback engine.

## Seeded Benchmark Scenario

- **Facility A – Metro General**, **Facility B – District Care**, **Facility C – Community Health Center**
- **Medicine X (Epinephrine 1mg)**: Facility A = `5 units` (`1.25/day` burn -> **4-day stockout**); Facility B = `100 units` (includes `40 units` expiring in 18 days -> `22 units` projected wastage); Facility C = `20 units`.
- **Medicine Y (Insulin Glargine)**: Facility A = `80`, Facility B = `10`, Facility C = `15`.
- **Medicine Z (Amoxicillin 500mg)**: Facility A = `20`, Facility B = `15`, Facility C = `120`.
- Plus **Paracetamol IV**, **Ceftriaxone 1g**, and **ORS Sachets**.

## Local Development & Verification

```bash
npm install
npm run lint           # Strict TypeScript check + ESLint (TS, React Hooks, WCAG jsx-a11y, Firestore rules)
npm run test:coverage  # Vitest unit, security (400/403/404/422/429), and WCAG tests with V8 coverage
npm run dev            # Full-stack Express + Vite on http://localhost:3000
```

## Google Cloud Run Deployment

```bash
gcloud run deploy medsupply-ai \
  --source . \
  --region us-central1 \
  --set-env-vars NODE_ENV=production,ENFORCE_FRAME_DENY=true \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest \
  --allow-unauthenticated
```
