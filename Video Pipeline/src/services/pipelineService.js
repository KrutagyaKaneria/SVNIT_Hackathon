const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const cloudinary = require("../config/cloudinary");

const { extractAudio, transcribeAudio } = require("./transcriptionService");
const { selectPositiveSegments } = require("./aiSelectionService");
const { processVideo } = require("./videoProcessor");
const { secondsToHHMMSS } = require("../utils/timeUtils");

const uploadsDir = path.join(__dirname, "../../uploads");

async function downloadVideo(url) {
  const filePath = path.join(uploadsDir, "temp_input.mp4");

  await fs.ensureDir(uploadsDir);

  const response = await axios({
    method: "GET",
    url,
    responseType: "stream",
  });

  const writer = fs.createWriteStream(filePath);
  response.data.pipe(writer);

  return new Promise((resolve, reject) => {
    writer.on("finish", () => resolve(filePath));
    writer.on("error", reject);
  });
}

async function processVideoPipeline(videoUrl) {
  try {

    console.log("⬇️ Downloading video...");
    const localVideoPath = await downloadVideo(videoUrl);

    console.log("🔊 Extracting audio...");
    const audioPath = await extractAudio(localVideoPath);

    console.log("🧠 Transcribing...");
    const segments = await transcribeAudio(audioPath);

    console.log("✨ Selecting positive clips...");
    const selected = await selectPositiveSegments(segments);

    const MAX_REEL_DURATION = 38;
    let totalDuration = 0;
    let finalClips = [];

    for (let clip of selected) {

      let start = clip.start;
      let end = clip.end;

      if (end <= start) continue;

      if (finalClips.length > 0) {
        const last = finalClips[finalClips.length - 1];
        if (start < last.endSec) {
          start = last.endSec + 0.3;
        }
      }

      const duration = end - start;
      if (duration < 5) continue;

      if (totalDuration + duration > MAX_REEL_DURATION) break;

      finalClips.push({
        startSec: start,
        endSec: end,
        start: secondsToHHMMSS(start),
        end: secondsToHHMMSS(end)
      });

      totalDuration += duration;
    }

    if (finalClips.length === 0) {
      throw new Error("No valid clips selected.");
    }

    console.log("🎬 Generating reel...");
    const reelPath = await processVideo(finalClips);

    console.log("☁️ Uploading reel to final-reels folder...");
    const uploadResult = await cloudinary.uploader.upload(reelPath, {
      resource_type: "video",
      folder: "final-reels"
    });

    console.log("✅ Reel Uploaded:", uploadResult.secure_url);

    // Cleanup
    await fs.emptyDir(path.join(__dirname, "../../output/clips"));
    await fs.remove(localVideoPath);
    await fs.remove(audioPath);

    console.log("🧹 Cleanup complete");

  } catch (err) {
    console.error("❌ Pipeline error:", err.message || err);
  }
}

module.exports = processVideoPipeline;