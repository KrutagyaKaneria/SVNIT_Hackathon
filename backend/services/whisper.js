const fs = require('fs');
const path = require('path');
const os = require('os');

/**
 * Transcribe an audio buffer using Groq's Whisper implementation.
 * Faster and more reliable than OpenAI for many users.
 * @param {Buffer} audioBuffer - The audio file buffer
 * @param {string} [mimeType='audio/webm'] - The MIME type of the audio
 * @returns {Promise<string>} The transcribed text
 */
async function transcribeAudio(audioBuffer, mimeType = 'audio/webm') {
    const apiKey = process.env.GROQ_API_KEY;
    const baseUrl = "https://api.groq.com/openai/v1/audio/transcriptions";
    const model = "whisper-large-v3-turbo";

    // Write buffer to a temp file
    const ext = mimeType.includes('wav') ? '.wav' : mimeType.includes('mp4') ? '.mp4' : '.webm';
    const tempPath = path.join(os.tmpdir(), `groq_whisper_${Date.now()}${ext}`);

    try {
        fs.writeFileSync(tempPath, audioBuffer);

        // Groq STT requires multipart/form-data
        const formData = new FormData();
        formData.append("file", new Blob([audioBuffer], { type: mimeType }), `audio${ext}`);
        formData.append("model", model);
        formData.append("response_format", "text");

        const response = await fetch(baseUrl, {
            method: "POST",
            headers: {
                "Authorization": `Bearer ${apiKey}`,
            },
            body: formData,
        });

        if (!response.ok) {
            const err = await response.text();
            throw new Error(`Groq STT Error (${response.status}): ${err}`);
        }

        const text = await response.text();
        return text.trim();
    } catch (err) {
        console.error("❌ Transcribe error:", err);
        throw err;
    } finally {
        // Clean up temp file
        try { fs.unlinkSync(tempPath); } catch { }
    }
}

module.exports = { transcribeAudio };
