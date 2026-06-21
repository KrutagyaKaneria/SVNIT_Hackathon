const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { query } = require('../db');
const { generateInterviewContext } = require('../services/llm');
const { synthesizeSpeech } = require('../services/tts');

const router = express.Router();

/**
 * POST /api/start-session
 * Body: { businessPrompt: string }
 * Returns: { sessionId, context, firstQuestion, audioBase64 }
 */
router.post('/start-session', async (req, res) => {
    try {
        const { businessPrompt, campaignId } = req.body;
        let finalPrompt = businessPrompt;

        // If campaignId is provided, fetch the prompt from the campaign
        if (campaignId) {
            const { rows } = await query('SELECT business_prompt FROM campaigns WHERE id = $1', [campaignId]);
            if (rows.length > 0) {
                finalPrompt = rows[0].business_prompt;
            }
        }

        if (!finalPrompt || !finalPrompt.trim()) {
            return res.status(400).json({ error: 'businessPrompt or campaignId is required' });
        }

        // 1. Generate context + first question via LLM
        const { context, firstQuestion } = await generateInterviewContext(finalPrompt.trim());

        // 2. Generate TTS audio for the first question
        const audioBase64 = await synthesizeSpeech(firstQuestion);

        // 3. Create session in DB
        const sessionId = uuidv4();
        await query(
            `INSERT INTO sessions (id, campaign_id, business_prompt, context_summary, transcript, question_count)
       VALUES ($1, $2, $3, $4, $5, $6)`,
            [sessionId, campaignId || null, finalPrompt.trim(), context, `[00:00] Q1: ${firstQuestion}`, 1]
        );

        console.log(`✅ Session created: ${sessionId}`);

        res.json({
            sessionId,
            context,
            firstQuestion,
            audioBase64,
        });
    } catch (err) {
        console.error('❌ start-session error:', err);
        res.status(500).json({ error: 'Failed to start session' });
    }
});

module.exports = router;
