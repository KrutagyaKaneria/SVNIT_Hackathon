const express = require('express');
const multer = require('multer');
const { query } = require('../db');
const { uploadVideo } = require('../services/cloudinary');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 200 * 1024 * 1024 } }); // 200MB max

/**
 * POST /api/end-session
 * Multipart: sessionId (field), video (file)
 * Returns: { success, videoUrl }
 */
router.post('/end-session', upload.single('video'), async (req, res) => {
    try {
        const { sessionId } = req.body;

        if (!sessionId) {
            return res.status(400).json({ error: 'sessionId is required' });
        }

        // 1. Verify session exists
        const { rows } = await query('SELECT id FROM sessions WHERE id = $1', [sessionId]);
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Session not found' });
        }

        // 2. Save the video file (Cloudinary)
        let videoUrl = null;
        let cloudinaryPublicId = null;

        if (req.file && req.file.buffer.length > 0) {
            try {
                const uploadResult = await uploadVideo(req.file.buffer, sessionId);
                videoUrl = uploadResult.secure_url;
                cloudinaryPublicId = uploadResult.public_id;
            } catch (uploadErr) {
                console.error('❌ Cloudinary upload failed, falling back to local:', uploadErr);
                // Fallback to local storage if Cloudinary fails
                const { saveVideo } = require('../services/storage');
                videoUrl = saveVideo(sessionId, req.file.buffer);
            }
        }

        // 3. Update the session with the video URL and Cloudinary public ID
        if (videoUrl) {
            await query(
                'UPDATE sessions SET video_url = $1, cloudinary_public_id = $2 WHERE id = $3',
                [videoUrl, cloudinaryPublicId, sessionId]
            );
        }

        console.log(`✅ Session ${sessionId} ended. Video: ${videoUrl || 'none'}`);

        res.json({
            success: true,
            videoUrl,
            cloudinaryPublicId
        });
    } catch (err) {
        console.error('❌ end-session error:', err);
        res.status(500).json({ error: 'Failed to end session' });
    }
});

module.exports = router;
