require("dotenv").config();
const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const ffmpeg = require("./src/config/ffmpeg");

const cloudinary = require("./src/config/cloudinary");
const { extractAudio, transcribeAudio } = require("./src/services/transcriptionService");
const { selectPositiveSegments } = require("./src/services/aiSelectionService");
const { processVideo } = require("./src/services/videoProcessor");
const { secondsToHHMMSS } = require("./src/utils/timeUtils");

const app = express();
app.use(bodyParser.json());

const uploadsDir = path.join(__dirname, "uploads");

// Prevent duplicate processing
const processingVideos = new Set();


// 🔹 Download video from Cloudinary
async function downloadVideo(url) {
  const filePath = path.join(uploadsDir, `temp_${Date.now()}.mp4`);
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


// 🔹 Convert video to MP4 if needed
async function convertVideoToMp4(inputPath) {
  const outputPath = inputPath.replace(path.extname(inputPath), ".mp4");
  if (inputPath === outputPath) return inputPath; // Already MP4

  console.log("🔄 Converting WebM/other to MP4...");

  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions("-c:v libx264", "-crf 23", "-preset fast", "-c:a aac", "-b:a 128k")
      .save(outputPath)
      .on("end", async () => {
        await fs.remove(inputPath); // Delete original
        console.log("✅ Conversion complete:", outputPath);
        resolve(outputPath);
      })
      .on("error", reject);
  });
}

// 🔥 MAIN PIPELINE
async function processVideoPipeline(videoUrl, publicId) {

  if (processingVideos.has(publicId)) {
    console.log("⚠️ Already processing this video, skipping...");
    return;
  }

  processingVideos.add(publicId);

  try {

    console.log("⬇️ Downloading video...");
    let localVideoPath = await downloadVideo(videoUrl);

    // 🔄 Auto-convert to MP4 compatibility
    localVideoPath = await convertVideoToMp4(localVideoPath);

    console.log("🔊 Extracting audio...");
    const audioPath = await extractAudio(localVideoPath);

    console.log("🧠 Transcribing...");
    const segments = await transcribeAudio(audioPath);

    console.log("All transcription segments:", segments ? segments.length : 0);

    if (!segments || segments.length === 0) {
      console.log("⚠️ No transcription found. Skipping.");
      return;
    }

    console.log("✨ Selecting positive segments...");
    const selected = await selectPositiveSegments(segments);

    console.log("Selected from Gemini:", selected);

    // 🔥 FALLBACK LOGIC
    let usableSegments = selected;

    if (!usableSegments || usableSegments.length === 0) {
      console.log("⚠️ No positive segments found. Using fallback segments.");

      usableSegments = segments
        .filter(s => (s.end - s.start) >= 5)
        .slice(0, 3);
    }

    if (!usableSegments || usableSegments.length === 0) {
      console.log("❌ Still no usable segments. Ending pipeline safely.");
      return;
    }

    // 🎬 Build final 30–40 sec reel
    const MAX_REEL_DURATION = 38;
    let totalDuration = 0;
    let finalClips = [];

    for (let clip of usableSegments) {

      let start = clip.start;
      let end = clip.end;

      if (end <= start) continue;

      // Prevent overlap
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
        end: secondsToHHMMSS(end),
        text: clip.text || "",
        words: clip.words || []
      });

      totalDuration += duration;
    }

    if (finalClips.length === 0) {
      console.log("❌ No valid clips after filtering.");
      return;
    }

    console.log("🎬 Generating reel...");
    const reelPath = await processVideo(localVideoPath, finalClips);

    console.log("☁️ Uploading reel to final-reels folder...");

    // Using original public_id + _final so user can easily identify it
    const finalPublicId = `${publicId}_final`;

    const uploadResult = await cloudinary.uploader.upload(reelPath, {
      resource_type: "video",
      folder: "final-reels",
      public_id: finalPublicId,
      overwrite: true
    });

    console.log("✅ Final Reel URL:", uploadResult.secure_url);

    // 🔗 NOTIFY BACKEND
    try {
      // public_id is like "reels/SESSION_ID"
      const sessionId = publicId.split("/").pop();
      const backendUrl = process.env.BACKEND_URL || "http://localhost:5000";

      console.log(`📡 Notifying backend at ${backendUrl}/api/sessions/${sessionId}/final-reel`);

      await axios.post(`${backendUrl}/api/sessions/${sessionId}/final-reel`, {
        finalReelUrl: uploadResult.secure_url
      });

      console.log("✅ Backend notified successfully.");
    } catch (notifyErr) {
      console.error("⚠️ Failed to notify backend:", notifyErr.message || notifyErr);
    }

    // Cleanup
    await fs.emptyDir(path.join(__dirname, "output/clips"));
    await fs.remove(localVideoPath);
    await fs.remove(audioPath);

    console.log("🧹 Cleanup complete.");

  } catch (err) {
    console.error("❌ Pipeline Error:", err.message || err);
  } finally {
    processingVideos.delete(publicId);
  }
}


// 🔹 CLOUDINARY WEBHOOK ROUTE
app.post("/cloudinary-webhook", async (req, res) => {
  try {

    const { secure_url, resource_type, asset_folder, public_id } = req.body;

    if (resource_type !== "video") {
      return res.status(200).send("Not a video upload.");
    }

    // ✅ Only trigger for reels folder
    if (asset_folder !== "reels") {
      console.log("⏭ Ignored upload (not in reels folder)");
      return res.status(200).send("Ignored");
    }

    console.log("🎥 Video detected in reels folder:", secure_url);

    processVideoPipeline(secure_url, public_id);

    res.status(200).send("Processing started");

  } catch (err) {
    console.error("Webhook error:", err);
    res.status(500).send("Webhook failure");
  }
});


// 🚀 START SERVER
app.listen(5001, () => {
  console.log("🚀 Server running on http://localhost:5001");
});