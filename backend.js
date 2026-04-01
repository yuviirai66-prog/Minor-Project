// ================================================================
//  BACKEND — Urban Tree Maintenance Website
//  File     : backend.js
//  Author   : [Member 2 Name] — Backend & API Development
//  Role     : REST API server, data storage, input validation,
//             quote management, and admin dashboard endpoint
//  Tech     : Node.js, Express.js, UUID, CORS, File System (JSON)
//  Frontend : Accepts requests from frontend.html (Fetch API)
//  Run with : node backend.js   (requires Node.js ≥ 16)
//  Install  : npm install express uuid cors
// ================================================================
 
const express = require('express');
const cors    = require('cors');
const { v4: uuidv4 } = require('uuid');
const fs      = require('fs');
const path    = require('path');
 
const app  = express();
const PORT = 3000;
 
// ─── MIDDLEWARE ──────────────────────────────────────────────────
app.use(cors());                          // Allow requests from frontend.html
app.use(express.json());                  // Parse incoming JSON bodies
app.use(express.urlencoded({ extended: true }));
 
// Serve frontend.html as the root page
app.use(express.static(path.join(__dirname)));
 
// ─── DATA STORE (JSON file as simple database) ───────────────────
// In a production app, replace this with MySQL / MongoDB / PostgreSQL
const DB_FILE = path.join(__dirname, 'quotes.json');
 
function readDB() {
  if (!fs.existsSync(DB_FILE)) return { quotes: [] };
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return { quotes: [] };
  }
}
 
function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
}
 
// ─── HELPERS ─────────────────────────────────────────────────────
 
/**
 * generateQuoteId()
 * Creates a short readable quote ID, e.g. "QT-A3F2"
 */
function generateQuoteId() {
  return 'QT-' + uuidv4().replace(/-/g, '').toUpperCase().slice(0, 4);
}
 
/**
 * validateQuoteBody(body)
 * Server-side validation — never trust the client alone.
 * Returns { valid: Boolean, errors: String[] }
 */
function validateQuoteBody(body) {
  const errors = [];
  const { firstName, lastName, email, phone, service } = body;
 
  if (!firstName || firstName.trim().length < 1)
    errors.push('First name is required.');
 
  if (!lastName || lastName.trim().length < 1)
    errors.push('Last name is required.');
 
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email.trim()))
    errors.push('A valid email address is required.');
 
  if (!phone || phone.trim().length < 7)
    errors.push('A valid phone number is required.');
 
  const validServices = [
    'pruning', 'health', 'planting',
    'emergency', 'removal', 'cabling', 'consultation'
  ];
  if (!service || !validServices.includes(service))
    errors.push('A valid service selection is required.');
 
  return { valid: errors.length === 0, errors };
}
 
// ────────────────────────────────────────────────────────────────
//  ROUTES
// ────────────────────────────────────────────────────────────────
 
// ── GET /  ───────────────────────────────────────────────────────
// Serves the frontend HTML file
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'frontend.html'));
});
 
// ── POST /api/quote ──────────────────────────────────────────────
// Called by frontend.html when user submits the quote form.
// Validates input, assigns a quote ID, saves to quotes.json
//
// Request body (JSON):
//   { firstName, lastName, email, phone, service, notes }
//
// Response (JSON):
//   Success → { success: true,  id: "QT-XXXX",  message: "..." }
//   Failure → { success: false, errors: [...],  message: "..." }
// ─────────────────────────────────────────────────────────────────
app.post('/api/quote', (req, res) => {
  const { firstName, lastName, email, phone, service, notes } = req.body;
 
  // 1. Validate
  const { valid, errors } = validateQuoteBody(req.body);
  if (!valid) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed.',
      errors
    });
  }
 
  // 2. Build quote record
  const quote = {
    id        : generateQuoteId(),
    firstName : firstName.trim(),
    lastName  : lastName.trim(),
    email     : email.trim().toLowerCase(),
    phone     : phone.trim(),
    service,
    notes     : notes ? notes.trim() : '',
    status    : 'pending',         // pending | confirmed | completed | cancelled
    createdAt : new Date().toISOString()
  };
 
  // 3. Persist to JSON database
  const db = readDB();
  db.quotes.push(quote);
  writeDB(db);
 
  // 4. Log to console (replace with a logger like Winston in production)
  console.log(`[NEW QUOTE] ${quote.id} — ${quote.firstName} ${quote.lastName} | ${quote.service} | ${quote.email}`);
 
  // 5. Respond to frontend
  return res.status(201).json({
    success : true,
    id      : quote.id,
    message : `Quote received! Reference: ${quote.id}`
  });
});
 
// ── GET /api/quotes ──────────────────────────────────────────────
// Returns all stored quote requests.
// Intended for admin / teacher demo purposes.
// In production: protect this with authentication middleware.
//
// Optional query params:
//   ?status=pending|confirmed|completed|cancelled
//   ?service=pruning|health|planting|...
//
// Response: { success: true, total: N, quotes: [...] }
// ─────────────────────────────────────────────────────────────────
app.get('/api/quotes', (req, res) => {
  const db = readDB();
  let results = db.quotes;
 
  // Filter by status if provided
  if (req.query.status) {
    results = results.filter(q => q.status === req.query.status);
  }
 
  // Filter by service if provided
  if (req.query.service) {
    results = results.filter(q => q.service === req.query.service);
  }
 
  // Sort newest first
  results.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
 
  return res.status(200).json({
    success : true,
    total   : results.length,
    quotes  : results
  });
});
 
// ── GET /api/quotes/:id ──────────────────────────────────────────
// Fetch a single quote by its ID (e.g. QT-A3F2)
//
// Response (found)   : { success: true, quote: { ... } }
// Response (missing) : { success: false, message: "Not found." }
// ─────────────────────────────────────────────────────────────────
app.get('/api/quotes/:id', (req, res) => {
  const db    = readDB();
  const quote = db.quotes.find(q => q.id === req.params.id.toUpperCase());
 
  if (!quote) {
    return res.status(404).json({ success: false, message: 'Quote not found.' });
  }
 
  return res.status(200).json({ success: true, quote });
});
 
// ── PATCH /api/quotes/:id/status ─────────────────────────────────
// Update the status of a quote.
// Useful for admin panel: mark as confirmed, completed, cancelled.
//
// Request body: { status: "confirmed" | "completed" | "cancelled" }
// Response    : { success: true, quote: { ...updated } }
// ─────────────────────────────────────────────────────────────────
app.patch('/api/quotes/:id/status', (req, res) => {
  const validStatuses = ['pending', 'confirmed', 'completed', 'cancelled'];
  const { status } = req.body;
 
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({
      success : false,
      message : `Invalid status. Choose from: ${validStatuses.join(', ')}`
    });
  }
 
  const db  = readDB();
  const idx = db.quotes.findIndex(q => q.id === req.params.id.toUpperCase());
 
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'Quote not found.' });
  }
 
  db.quotes[idx].status    = status;
  db.quotes[idx].updatedAt = new Date().toISOString();
  writeDB(db);
 
  console.log(`[STATUS UPDATE] ${db.quotes[idx].id} → ${status}`);
 
  return res.status(200).json({ success: true, quote: db.quotes[idx] });
});
 
// ── DELETE /api/quotes/:id ───────────────────────────────────────
// Delete a quote record permanently.
// Response: { success: true, message: "Deleted." }
// ─────────────────────────────────────────────────────────────────
app.delete('/api/quotes/:id', (req, res) => {
  const db  = readDB();
  const idx = db.quotes.findIndex(q => q.id === req.params.id.toUpperCase());
 
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'Quote not found.' });
  }
 
  const removed = db.quotes.splice(idx, 1)[0];
  writeDB(db);
 
  console.log(`[DELETED] Quote ${removed.id}`);
 
  return res.status(200).json({ success: true, message: `Quote ${removed.id} deleted.` });
});
 
// ── GET /api/stats ───────────────────────────────────────────────
// Returns summary statistics about all quote requests.
// Useful for the admin dashboard / teacher demo.
//
// Response: { success, total, byStatus: {...}, byService: {...}, recent: [...] }
// ─────────────────────────────────────────────────────────────────
app.get('/api/stats', (req, res) => {
  const db = readDB();
  const quotes = db.quotes;
 
  // Tally by status
  const byStatus = { pending: 0, confirmed: 0, completed: 0, cancelled: 0 };
  quotes.forEach(q => { if (byStatus[q.status] !== undefined) byStatus[q.status]++; });
 
  // Tally by service
  const byService = {};
  quotes.forEach(q => {
    byService[q.service] = (byService[q.service] || 0) + 1;
  });
 
  // 5 most recent
  const recent = [...quotes]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 5)
    .map(q => ({ id: q.id, name: `${q.firstName} ${q.lastName}`, service: q.service, status: q.status, createdAt: q.createdAt }));
 
  return res.status(200).json({
    success  : true,
    total    : quotes.length,
    byStatus,
    byService,
    recent
  });
});
 
// ── 404 Handler ──────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.method} ${req.path} not found.` });
});
 
// ── Global Error Handler ─────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[SERVER ERROR]', err.stack);
  res.status(500).json({ success: false, message: 'Internal server error.' });
});
 
// ─── START SERVER ────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════╗');
  console.log(`  ║  ArborCo Backend running on :${PORT}   ║`);
  console.log('  ║  http://localhost:3000               ║');
  console.log('  ╠══════════════════════════════════════╣');
  console.log('  ║  API Endpoints:                      ║');
  console.log('  ║  POST   /api/quote                   ║');
  console.log('  ║  GET    /api/quotes                  ║');
  console.log('  ║  GET    /api/quotes/:id              ║');
  console.log('  ║  PATCH  /api/quotes/:id/status       ║');
  console.log('  ║  DELETE /api/quotes/:id              ║');
  console.log('  ║  GET    /api/stats                   ║');
  console.log('  ╚══════════════════════════════════════╝');
  console.log('');
});