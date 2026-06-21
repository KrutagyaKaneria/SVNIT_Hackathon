const express = require("express");
const router = express.Router();
const processVideoPipeline = require("../services/pipelineService");

// Cloudinary Webhook Endpoint
router.post("/cloudinary-webhook", async (req, res) => {
  try {

    const { secure_url, resource_type, public_id } = req.body;

    if (resource_type !== "video") {
      return res.status(200).send("Not a video upload");
    }

    // Only trigger if uploaded inside 'reels' folder
    if (!public_id || !public_id.startsWith("reels/")) {
      console.log("⏭ Ignored upload (not in reels folder)");
      return res.status(200).send("Ignored");
    }

    console.log("🎥 Video detected in reels folder:", secure_url);

    // Run processing async (do not block webhook)
    processVideoPipeline(secure_url);

    res.status(200).send("Processing started");

  } catch (err) {
    console.error("Webhook error:", err);
    res.status(500).send("Webhook failed");
  }
});

module.exports = router;    