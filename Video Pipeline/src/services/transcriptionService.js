const fs = require("fs");
const path = require("path");
const ffmpeg = require("../config/ffmpeg");
const { createClient } = require("@deepgram/sdk");
require("dotenv").config();

const deepgram = createClient(process.env.DEEPGRAM_API_KEY);

async function extractAudio(videoPath) {
  const audioPath = path.join(__dirname, "../../uploads/audio.mp3");

  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .noVideo()
      .audioCodec("libmp3lame")
      .save(audioPath)
      .on("end", () => resolve(audioPath))
      .on("error", reject);
  });
}

async function transcribeAudio(audioPath) {
  const audioBuffer = fs.readFileSync(audioPath);
  console.log(`🔍 Audio file size: ${(audioBuffer.length / 1024).toFixed(1)} KB`);

  const MAX_RETRIES = 3;
  let response;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    response = await deepgram.listen.prerecorded.transcribeFile(
      audioBuffer,
      {
        model: "nova-2",
        smart_format: true,
        utterances: true,
        words: true
      }
    );

    // Check if Deepgram returned an error
    if (response?.error || !response?.result) {
      const errName = response?.error?.name || "Unknown";
      console.log(`⚠️ Deepgram error (attempt ${attempt}/${MAX_RETRIES}): ${errName}`);
      if (attempt < MAX_RETRIES) {
        const waitSec = 10 * attempt;
        console.log(`⏳ Retrying Deepgram in ${waitSec}s...`);
        await new Promise(r => setTimeout(r, waitSec * 1000));
        continue;
      }
    } else {
      break; // Success
    }
  }

  // Handle multiple possible SDK response structures
  const utterances =
    response?.result?.results?.utterances ||
    response?.results?.utterances ||
    response?.result?.utterances ||
    null;

  if (!utterances || utterances.length === 0) {
    console.log("⚠️ No utterances found in transcription.");
    return [];
  }

  return utterances.map(u => ({
    start: u.start,
    end: u.end,
    text: u.transcript,
    words: (u.words || []).map(w => ({
      word: w.punctuated_word || w.word,
      start: w.start,
      end: w.end
    }))
  }));
}

module.exports = { extractAudio, transcribeAudio };