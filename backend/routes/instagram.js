const express = require('express');
const fetch = require('node-fetch');
const router = express.Router();

/**
 * POST /api/post-reel
 * Body: { videoUrl, caption }
 * 
 */

// Convert Cloudinary URL to MP4 format (Instagram compatible)
function convertCloudinaryToMp4(url) {
    if (!url) return url;

    // If already mp4, return as-is
    if (url.includes('.mp4')) return url;

    // Insert f_mp4 transformation after /upload/
    return url.replace('/upload/', '/upload/f_mp4/');
}

router.post('/post-reel', async (req, res) => {
    try {
        const { videoUrl, caption } = req.body;
        const mp4VideoUrl = convertCloudinaryToMp4(videoUrl);
        const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN;
        const userId = process.env.INSTAGRAM_IG_USER_ID;

        if (!videoUrl) {
            return res.status(400).json({ error: 'videoUrl is required' });
        }

        if (!accessToken || !userId) {
            return res.status(500).json({ error: 'Instagram credentials not configured on server' });
        }

        console.log(`📸 Starting Instagram upload for: ${mp4VideoUrl}`);

        // Step 1: Create Media Container
        const containerRes = await fetch(`https://graph.facebook.com/v24.0/${userId}/media`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                media_type: 'REELS',
                video_url: mp4VideoUrl,
                caption: caption || 'Posted from TestiFlow 🚀',
                access_token: accessToken
            })
        });

        const containerData = await containerRes.json();
        if (containerData.error) {
            console.error('❌ Instagram Container Error:', containerData.error);
            return res.status(400).json({ error: containerData.error.message });
        }

        const creationId = containerData.id;
        console.log(`✅ Media container created: ${creationId}. Waiting for processing...`);

        // Wait for processing (In a real app, you'd use a webhook or poll, but for this task we will try to publish after a short delay or simple polling)
        // For simplicity as per request, we attempt to publish. 
        // NOTE: Reels take time to process. If this fails immediately, the user might need to retry.

        let published = false;
        let attempts = 0;
        let publishData = null;

        while (!published && attempts < 10) {
            attempts++;
            console.log(`🔄 Attempting to publish (Attempt ${attempts})...`);

            // Wait 10 seconds between attempts for processing
            await new Promise(resolve => setTimeout(resolve, 10000));

            const publishRes = await fetch(`https://graph.facebook.com/v24.0/${userId}/media_publish`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    creation_id: creationId,
                    access_token: accessToken
                })
            });

            publishData = await publishRes.json();

            if (!publishData.error) {
                published = true;
            } else {
                console.log(`⏳ Still processing or error: ${publishData.error.message}`);
                // If it's a specific "processing" error, we continue, otherwise we might stop.
            }
        }

        if (published) {
            console.log(`🚀 Reel published successfully! ID: ${publishData.id}`);
            return res.json({ success: true, id: publishData.id });
        } else {
            return res.status(400).json({ error: publishData?.error?.message || 'Failed to publish reel after multiple attempts' });
        }

    } catch (err) {
        console.error('❌ Instagram Post Error:', err);
        res.status(500).json({ error: 'Internal server error during Instagram upload' });
    }
});

module.exports = router;
