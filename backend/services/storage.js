const fs = require('fs');
const path = require('path');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

/**
 * Save a video buffer to the uploads directory.
 * @param {string} sessionId - The session UUID
 * @param {Buffer} fileBuffer - The video file buffer
 * @returns {string} The relative path to the saved file
 */
function saveVideo(sessionId, fileBuffer) {
    // Ensure uploads directory exists
    if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }

    const filename = `${sessionId}.webm`;
    const filePath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(filePath, fileBuffer);

    return `/uploads/${filename}`;
}

module.exports = { saveVideo };
