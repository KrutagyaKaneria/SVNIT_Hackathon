const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../db');
const auth = require('../middleware/auth');

const router = express.Router();

/**
 * GET /api/campaigns
 * List all campaigns for the logged-in user
 */
router.get('/', auth, async (req, res) => {
    try {
        const { rows } = await query(
            `SELECT c.*, COUNT(s.id) as response_count 
       FROM campaigns c 
       LEFT JOIN sessions s ON c.id = s.campaign_id 
       WHERE c.user_id = $1 
       GROUP BY c.id 
       ORDER BY c.created_at DESC`,
            [req.user.id]
        );
        res.json(rows);
    } catch (err) {
        console.error('❌ GET campaigns error:', err);
        res.status(500).json({ error: 'Failed to fetch campaigns' });
    }
});

/**
 * POST /api/campaigns
 * Create a new feedback campaign
 */
router.post('/', auth, async (req, res) => {
    try {
        const { name, businessPrompt } = req.body;
        if (!name || !businessPrompt) {
            return res.status(400).json({ error: 'Name and businessPrompt are required' });
        }

        const id = uuidv4();
        await query(
            'INSERT INTO campaigns (id, user_id, name, business_prompt) VALUES ($1, $2, $3, $4)',
            [id, req.user.id, name, businessPrompt]
        );

        res.status(201).json({ id, name, businessPrompt });
    } catch (err) {
        console.error('❌ POST campaign error:', err);
        res.status(500).json({ error: 'Failed to create campaign' });
    }
});

const { getFinalReels } = require('../services/cloudinary');

/**
 * GET /api/campaigns/:id/sessions
 * List testimonials for a specific campaign, cross-referencing final processed reels.
 */
router.get('/:id/sessions', auth, async (req, res) => {
    try {
        // 1. Get raw sessions from DB
        const { rows: sessions } = await query(
            'SELECT * FROM sessions WHERE campaign_id = $1 ORDER BY created_at DESC',
            [req.params.id]
        );

        // 2. Fetch final processed reels from Cloudinary
        const finalReels = await getFinalReels();

        // 3. Match sessions with final reels
        // Priority: 1. DB Column (Sync) -> 2. Cloudinary Folder Search (Discovery Fallback)
        const enrichedSessions = sessions.map(s => {
            const finalReelDiscovery = finalReels.find(r => r.public_id === `final-reels/${s.id}`);
            return {
                ...s,
                final_reel_url: s.final_reel_url || (finalReelDiscovery ? finalReelDiscovery.secure_url : null)
            };
        });

        res.json(enrichedSessions);
    } catch (err) {
        console.error('❌ GET campaign sessions error:', err);
        res.status(500).json({ error: 'Failed to fetch sessions' });
    }
});

module.exports = router;
