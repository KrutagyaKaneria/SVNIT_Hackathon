const cloudinary = require('cloudinary').v2;
const streamifier = require('streamifier');

cloudinary.config({
    cloud_name: process.env.CLOUD_NAME,
    api_key: process.env.API_KEY,
    api_secret: process.env.API_SECRET,
});

/**
 * Upload a video buffer to Cloudinary.
 * @param {Buffer} buffer - The video file buffer
 * @param {string} publicId - Optional public ID for the file
 * @returns {Promise<object>} The Cloudinary upload result
 */
function uploadVideo(buffer, publicId) {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                resource_type: 'video',
                folder: 'reels',
                public_id: publicId,
            },
            (error, result) => {
                if (error) return reject(error);
                resolve(result);
            }
        );

        streamifier.createReadStream(buffer).pipe(uploadStream);
    });
}

/**
 * Fetch all processed reels from the 'final-reels' folder.
 * @returns {Promise<Array>} List of resources with their secure_urls and public_ids
 */
async function getFinalReels() {
    try {
        const result = await cloudinary.api.resources({
            type: 'upload',
            prefix: 'final-reels/',
            resource_type: 'video',
            max_results: 500
        });
        return result.resources;
    } catch (error) {
        console.error('❌ Cloudinary search error:', error);
        return [];
    }
}

module.exports = { uploadVideo, getFinalReels };
