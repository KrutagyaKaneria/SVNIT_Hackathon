const { ElevenLabsClient } = require('@elevenlabs/elevenlabs-js');

const client = new ElevenLabsClient({
    apiKey: process.env.ELEVENLABS_API_KEY,
});

/**
 * Synthesize speech from text using ElevenLabs TTS.
 * @param {string} text - The text to convert to speech
 * @returns {Promise<string>} Base64-encoded MP3 audio
 */
async function synthesizeSpeech(text) {
    const audioStream = await client.textToSpeech.convert(
        process.env.ELEVENLABS_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb', // Default: "George" warm male voice
        {
            text,
            model_id: 'eleven_multilingual_v2',
            output_format: 'mp3_44100_128',
        }
    );

    // Collect stream chunks into a buffer
    const chunks = [];
    for await (const chunk of audioStream) {
        chunks.push(chunk);
    }
    const buffer = Buffer.concat(chunks);

    return buffer.toString('base64');
}

module.exports = { synthesizeSpeech };
