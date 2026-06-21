const express = require('express');
const { query } = require('../db');

const router = express.Router();

/**
 * POST /api/sessions/:id/final-reel
 * Body: { finalReelUrl: string }
 * Updates a session with its final processed reel URL.
 */
router.post('/sessions/:id/final-reel', async (req, res) => {
    try {
        const { id } = req.params;
        const { finalReelUrl } = req.body;

        if (!finalReelUrl) {
            return res.status(400).json({ error: 'finalReelUrl is required' });
        }

        // 1. Verify session exists
        const { rows } = await query('SELECT id FROM sessions WHERE id = $1', [id]);
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Session not found' });
        }

        // 2. Update the session with the final reel URL
        await query(
            'UPDATE sessions SET final_reel_url = $1 WHERE id = $2',
            [finalReelUrl, id]
        );

        console.log(`✨ Final reel updated for session ${id}: ${finalReelUrl}`);

        res.json({
            success: true,
            message: 'Final reel URL updated successfully',
            finalReelUrl
        });
    } catch (err) {
        console.error('❌ Final reel update error:', err);
        res.status(500).json({ error: 'Failed to update final reel URL' });
    }
});

module.exports = router;
