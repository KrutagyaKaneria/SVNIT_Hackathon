const express = require('express');
const multer = require('multer');
const { query } = require('../db');
const { transcribeAudio } = require('../services/whisper');
const { generateNextQuestion } = require('../services/llm');
const { synthesizeSpeech } = require('../services/tts');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage() });

/**
 * POST /api/next-question
 * Multipart: sessionId (field), audio (file)
 * Returns: { nextQuestion, audioBase64, done, questionNumber }
 */
router.post('/next-question', upload.single('audio'), async (req, res) => {
    try {
        const { sessionId } = req.body;

        if (!sessionId) {
            return res.status(400).json({ error: 'sessionId is required' });
        }

        // 1. Get current session from DB
        const { rows } = await query('SELECT * FROM sessions WHERE id = $1', [sessionId]);
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Session not found' });
        }

        const session = rows[0];

        // 2. Transcribe the audio answer via Whisper
        let answerText = '';
        if (req.file && req.file.buffer.length > 0) {
            answerText = await transcribeAudio(req.file.buffer, req.file.mimetype);
        }

        // Calculate timestamp using the DB (avoids timezone/clock sync issues)
        const { rows: timeRows } = await query(
            'SELECT EXTRACT(EPOCH FROM (NOW() - created_at))::int as offset FROM sessions WHERE id = $1',
            [sessionId]
        );
        const offsetSeconds = timeRows[0]?.offset || 0;
        const m = Math.floor(offsetSeconds / 60);
        const s = offsetSeconds % 60;
        const timestamp = `[${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}]`;

        // 3. Build updated transcript
        const updatedTranscript = session.transcript
            + `\n${timestamp} A${session.question_count}: ${answerText}`;

        const newQuestionCount = session.question_count + 1;

        // 4. Check if we've reached the max questions
        if (newQuestionCount > 4) {
            await query(
                'UPDATE sessions SET transcript = $1 WHERE id = $2',
                [updatedTranscript, sessionId]
            );
            return res.json({
                done: true,
                questionNumber: newQuestionCount,
                nextQuestion: null,
                audioBase64: null,
            });
        }

        // 5. Generate the next question via LLM
        const { nextQuestion, shouldEnd } = await generateNextQuestion(
            session.context_summary,
            updatedTranscript,
            answerText
        );

        // 5a. Handle Early Exit
        if (shouldEnd) {
            await query(
                'UPDATE sessions SET transcript = $1 WHERE id = $2',
                [updatedTranscript, sessionId]
            );
            console.log(`⏹ Early exit detected for session ${sessionId}`);
            return res.json({
                done: true,
                questionNumber: session.question_count,
                nextQuestion: null,
                audioBase64: null,
            });
        }

        // 6. Generate TTS audio for the next question
        const audioBase64 = await synthesizeSpeech(nextQuestion);

        // 7. Update transcript and question count in DB
        const fullTranscript = updatedTranscript + `\n${timestamp} Q${newQuestionCount}: ${nextQuestion}`;
        await query(
            'UPDATE sessions SET transcript = $1, question_count = $2 WHERE id = $3',
            [fullTranscript, newQuestionCount, sessionId]
        );

        console.log(`✅ Question ${newQuestionCount} generated for session ${sessionId}`);

        res.json({
            nextQuestion,
            audioBase64,
            done: false,
            questionNumber: newQuestionCount,
        });
    } catch (err) {
        console.error('❌ next-question error:', err);
        res.status(500).json({ error: 'Failed to generate next question' });
    }
});

module.exports = router;
