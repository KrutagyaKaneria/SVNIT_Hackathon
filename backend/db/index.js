const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

/**
 * Run a parameterized query against the database.
 */
async function query(text, params) {
  const result = await pool.query(text, params);
  return result;
}

/**
 * Initialize the database – create the sessions table if it doesn't exist.
 */
async function initDB() {
  const createUsersTable = `
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `;

  const createCampaignsTable = `
    CREATE TABLE IF NOT EXISTS campaigns (
      id UUID PRIMARY KEY,
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      business_prompt TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `;

  const createSessionsTable = `
    CREATE TABLE IF NOT EXISTS sessions (
      id UUID PRIMARY KEY,
      campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE,
      business_prompt TEXT, -- Deprecated, but keeping for compatibility
      context_summary TEXT,
      transcript TEXT DEFAULT '',
      video_url TEXT,
      question_count INTEGER DEFAULT 1,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `;

  await query(createUsersTable);
  await query(createCampaignsTable);
  await query(createSessionsTable);

  // Migration: Add campaign_id column if it doesn't exist (using a safe block)
  try {
    await query('ALTER TABLE sessions ADD COLUMN IF NOT EXISTS campaign_id UUID REFERENCES campaigns(id) ON DELETE CASCADE');
    await query('ALTER TABLE sessions ADD COLUMN IF NOT EXISTS cloudinary_public_id TEXT');
    await query('ALTER TABLE sessions ADD COLUMN IF NOT EXISTS final_reel_url TEXT');
  } catch (err) {
    // Ignore if column already exists or table is blank
  }

  console.log('✅ Database initialized – users, campaigns, and sessions tables ready');
}

module.exports = { query, initDB };
